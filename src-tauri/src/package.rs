//! Reading and validating `.nwlesson` packages.
//!
//! A package is a ZIP archive. Before anything is extracted, every entry is
//! checked against the rules in `spec/package-rules.json` (shared with the
//! TypeScript validator and CLI):
//!
//! - archive size, entry count, per-entry and total uncompressed size;
//! - compression ratio (ZIP-bomb protection);
//! - entry paths: relative, no `..`/`.`/empty segments, no backslashes,
//!   restricted characters, allowed top-level folders and file types;
//! - no symlinks, no encryption, only stored/deflated entries;
//! - no duplicate names (case-insensitive, as on macOS file systems).
//!
//! Extraction then enforces the sizes again on the actual decompressed bytes
//! (headers can lie), and checks each file's leading bytes match its type.
//! Output paths are built only from validated segments under a fresh
//! directory, so nothing can be written outside it.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{self, BufReader, Read};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use zip::CompressionMethod;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rules {
    pub manifest_name: String,
    pub allowed_root_dirs: Vec<String>,
    pub allowed_extensions: HashMap<String, String>,
    pub ignored_names: Vec<String>,
    pub max_archive_bytes: u64,
    pub max_total_uncompressed_bytes: u64,
    pub max_entry_bytes: u64,
    pub max_manifest_bytes: u64,
    pub max_entries: usize,
    pub max_compression_ratio: u64,
    pub compression_ratio_min_bytes: u64,
    pub max_path_length: usize,
    pub max_path_depth: usize,
}

/// The package rules compiled into the app from `spec/package-rules.json`.
pub fn rules() -> &'static Rules {
    static RULES: OnceLock<Rules> = OnceLock::new();
    RULES.get_or_init(|| {
        serde_json::from_str(include_str!("../../spec/package-rules.json"))
            .expect("spec/package-rules.json is invalid")
    })
}

/// Error shown to the presenter. `details` lists every problem found.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct PackageError {
    pub message: String,
    pub details: Vec<String>,
}

impl PackageError {
    fn new(message: impl Into<String>) -> Self {
        Self { message: message.into(), details: Vec::new() }
    }

    fn with_details(message: impl Into<String>, details: Vec<String>) -> Self {
        Self { message: message.into(), details }
    }
}

/// A validated, extracted package.
#[derive(Debug)]
pub struct OpenedPackage {
    /// Raw `lesson.json` text (valid JSON; semantic checks happen in the UI).
    pub manifest_json: String,
    /// Directory the package was extracted to.
    pub dir: PathBuf,
    /// Package path (e.g. `scenes/network.svg`) → extracted file and MIME type.
    pub files: HashMap<String, PackageFile>,
}

#[derive(Debug, Clone)]
pub struct PackageFile {
    pub path: PathBuf,
    pub mime: String,
    pub size: u64,
}

const MAX_REPORTED_ISSUES: usize = 50;
const MAGIC_HEAD_BYTES: usize = 64;

fn segment_ok(segment: &str) -> bool {
    let mut chars = segment.chars();
    match chars.next() {
        Some(c) if c.is_ascii_alphanumeric() => {}
        _ => return false,
    }
    chars.all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

/// Lower-cased extension without the dot, or "" if there is none.
pub fn extension_of(path: &str) -> String {
    let name = path.rsplit('/').next().unwrap_or(path);
    match name.rfind('.') {
        Some(dot) if dot > 0 => name[dot + 1..].to_ascii_lowercase(),
        _ => String::new(),
    }
}

pub fn is_ignored(path: &str, rules: &Rules) -> bool {
    path.split('/').any(|segment| rules.ignored_names.iter().any(|n| n == segment))
}

/// Mirrors `checkEntryPath` in src/lesson/packageRules.ts.
pub fn check_entry_path(path: &str, rules: &Rules) -> Result<(), String> {
    if path.is_empty() {
        return Err("empty path".into());
    }
    if path.chars().count() > rules.max_path_length {
        return Err(format!("path longer than {} characters", rules.max_path_length));
    }
    let segments: Vec<&str> = path.split('/').collect();
    if segments.len() > rules.max_path_depth {
        return Err(format!("path deeper than {} levels", rules.max_path_depth));
    }
    if let Some(bad) = segments.iter().find(|s| !segment_ok(s)) {
        return Err(if bad.is_empty() {
            "absolute path, empty segment or trailing slash".into()
        } else {
            format!("\"{bad}\" is not an allowed name")
        });
    }
    if segments.len() == 1 {
        return if path == rules.manifest_name {
            Ok(())
        } else {
            Err(format!("only {} may be at the top level", rules.manifest_name))
        };
    }
    if !rules.allowed_root_dirs.iter().any(|d| d == segments[0]) {
        return Err(format!("\"{}/\" is not an allowed folder", segments[0]));
    }
    let ext = extension_of(path);
    if !rules.allowed_extensions.contains_key(&ext) {
        return Err(format!("\".{ext}\" files are not allowed"));
    }
    Ok(())
}

/// Mirrors `checkMagicBytes` in src/lesson/packageRules.ts.
pub fn check_magic(path: &str, head: &[u8]) -> Result<(), String> {
    let ok = match extension_of(path).as_str() {
        "png" => head.starts_with(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]),
        "jpg" | "jpeg" => head.starts_with(&[0xff, 0xd8, 0xff]),
        "mp4" => head.len() >= 8 && &head[4..8] == b"ftyp",
        "svg" => {
            let text = String::from_utf8_lossy(head);
            text.trim_start_matches('\u{feff}').trim_start().starts_with('<')
        }
        _ => true,
    };
    if ok {
        Ok(())
    } else {
        Err(format!("content does not match its .{} extension", extension_of(path)))
    }
}

struct PlannedEntry {
    index: usize,
    name: String,
    size: u64,
}

/// Validate `archive_path` and extract it into `dest_dir` (which must not
/// exist yet). On any failure `dest_dir` is removed.
pub fn open_package(archive_path: &Path, dest_dir: &Path, rules: &Rules) -> Result<OpenedPackage, PackageError> {
    let result = open_package_inner(archive_path, dest_dir, rules);
    if result.is_err() {
        let _ = fs::remove_dir_all(dest_dir);
    }
    result
}

fn open_package_inner(archive_path: &Path, dest_dir: &Path, rules: &Rules) -> Result<OpenedPackage, PackageError> {
    let is_nwlesson = archive_path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("nwlesson"));
    if !is_nwlesson {
        return Err(PackageError::new("Only .nwlesson lesson packages can be opened."));
    }

    let meta = fs::metadata(archive_path).map_err(|e| PackageError::new(format!("Cannot read the file: {e}")))?;
    if !meta.is_file() {
        return Err(PackageError::new("This is not a file."));
    }
    if meta.len() > rules.max_archive_bytes {
        return Err(PackageError::new(format!(
            "The package is {} bytes; the maximum is {} bytes.",
            meta.len(),
            rules.max_archive_bytes
        )));
    }

    let file = File::open(archive_path).map_err(|e| PackageError::new(format!("Cannot open the file: {e}")))?;
    let mut archive = zip::ZipArchive::new(BufReader::new(file))
        .map_err(|_| PackageError::new("This file is not a valid lesson package (it is not a readable ZIP archive)."))?;
    if archive.len() > rules.max_entries {
        return Err(PackageError::new(format!(
            "The package has {} entries; the maximum is {}.",
            archive.len(),
            rules.max_entries
        )));
    }

    // ---- Pass 1: inspect metadata only, collect every issue. ----
    let mut issues: Vec<String> = Vec::new();
    let mut planned: Vec<PlannedEntry> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    let mut declared_total: u64 = 0;
    let mut has_manifest = false;

    for index in 0..archive.len() {
        let entry = match archive.by_index_raw(index) {
            Ok(e) => e,
            Err(_) => {
                issues.push(format!("entry {index}: unreadable"));
                continue;
            }
        };
        let name = match std::str::from_utf8(entry.name_raw()) {
            Ok(n) => n.to_owned(),
            Err(_) => {
                issues.push(format!("entry {index}: name is not valid UTF-8"));
                continue;
            }
        };
        if is_ignored(&name, rules) {
            continue;
        }
        if entry.is_symlink() {
            issues.push(format!("{name}: symbolic links are not allowed"));
            continue;
        }
        if entry.encrypted() {
            issues.push(format!("{name}: encrypted entries are not allowed"));
            continue;
        }
        if entry.is_dir() {
            let dir = name.trim_end_matches('/');
            let segments: Vec<&str> = dir.split('/').collect();
            if dir.is_empty()
                || !segments.iter().all(|s| segment_ok(s))
                || !rules.allowed_root_dirs.iter().any(|d| d == segments[0])
                || segments.len() >= rules.max_path_depth
            {
                issues.push(format!("{name}: folder is not allowed"));
            }
            continue;
        }
        if let Err(reason) = check_entry_path(&name, rules) {
            issues.push(format!("{name}: {reason}"));
            continue;
        }
        if !matches!(entry.compression(), CompressionMethod::Stored | CompressionMethod::Deflated) {
            issues.push(format!("{name}: unsupported compression method"));
            continue;
        }
        if !seen.insert(name.to_ascii_lowercase()) {
            issues.push(format!("{name}: duplicate entry"));
            continue;
        }
        let size = entry.size();
        if size > rules.max_entry_bytes {
            issues.push(format!("{name}: {size} bytes exceeds the {} byte limit", rules.max_entry_bytes));
            continue;
        }
        if size >= rules.compression_ratio_min_bytes
            && size / entry.compressed_size().max(1) > rules.max_compression_ratio
        {
            issues.push(format!("{name}: suspicious compression ratio (possible ZIP bomb)"));
            continue;
        }
        if name == rules.manifest_name {
            has_manifest = true;
            if size > rules.max_manifest_bytes {
                issues.push(format!("{name}: larger than {} bytes", rules.max_manifest_bytes));
            }
        }
        declared_total = declared_total.saturating_add(size);
        planned.push(PlannedEntry { index, name, size });
    }

    if !has_manifest {
        issues.push(format!("{} is missing", rules.manifest_name));
    }
    if declared_total > rules.max_total_uncompressed_bytes {
        issues.push(format!(
            "uncompressed size {declared_total} bytes exceeds the {} byte limit",
            rules.max_total_uncompressed_bytes
        ));
    }
    if !issues.is_empty() {
        issues.truncate(MAX_REPORTED_ISSUES);
        return Err(PackageError::with_details("This lesson package is not valid.", issues));
    }

    // ---- Pass 2: extract, enforcing sizes on the actual bytes. ----
    fs::create_dir_all(dest_dir.parent().unwrap_or(dest_dir))
        .map_err(|e| PackageError::new(format!("Cannot prepare the lesson cache: {e}")))?;
    fs::create_dir(dest_dir).map_err(|e| PackageError::new(format!("Cannot prepare the lesson cache: {e}")))?;

    let mut files = HashMap::new();
    let mut actual_total: u64 = 0;
    for item in &planned {
        let mut out_path = dest_dir.to_path_buf();
        for segment in item.name.split('/') {
            out_path.push(segment); // segments were validated: no "..", no separators
        }
        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent).map_err(|e| PackageError::new(format!("Cannot extract {}: {e}", item.name)))?;
        }

        let mut entry = archive
            .by_index(item.index)
            .map_err(|_| PackageError::new(format!("Cannot read {} from the package.", item.name)))?;
        let mut out = File::options()
            .write(true)
            .create_new(true)
            .open(&out_path)
            .map_err(|e| PackageError::new(format!("Cannot extract {}: {e}", item.name)))?;
        let written = io::copy(&mut (&mut entry).take(item.size + 1), &mut out)
            .map_err(|_| PackageError::new(format!("{} is corrupt (decompression or checksum failed).", item.name)))?;
        if written != item.size {
            return Err(PackageError::new(format!("{} does not match its declared size.", item.name)));
        }
        actual_total += written;
        if actual_total > rules.max_total_uncompressed_bytes {
            return Err(PackageError::new("The package expands beyond the size limit."));
        }

        let mut head = Vec::with_capacity(MAGIC_HEAD_BYTES);
        File::open(&out_path)
            .and_then(|f| f.take(MAGIC_HEAD_BYTES as u64).read_to_end(&mut head))
            .map_err(|e| PackageError::new(format!("Cannot read {}: {e}", item.name)))?;
        if let Err(reason) = check_magic(&item.name, &head) {
            return Err(PackageError::new(format!("{}: {reason}.", item.name)));
        }

        let mime = rules
            .allowed_extensions
            .get(&extension_of(&item.name))
            .cloned()
            .unwrap_or_else(|| "application/json".into());
        files.insert(item.name.clone(), PackageFile { path: out_path, mime, size: written });
    }

    let manifest_path = &files[&rules.manifest_name].path;
    let manifest_json = fs::read_to_string(manifest_path)
        .map_err(|_| PackageError::new(format!("{} is not valid UTF-8 text.", rules.manifest_name)))?;
    if let Err(e) = serde_json::from_str::<serde_json::Value>(&manifest_json) {
        return Err(PackageError::new(format!("{} is not valid JSON: {e}", rules.manifest_name)));
    }

    Ok(OpenedPackage { manifest_json, dir: dest_dir.to_path_buf(), files })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use zip::write::SimpleFileOptions;

    const MANIFEST: &str = r#"{"formatVersion":"1.0","id":"t","title":"T","version":"1","topics":[]}"#;
    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];

    fn build_zip(path: &Path, entries: &[(&str, &[u8])], method: CompressionMethod) {
        let mut w = zip::ZipWriter::new(File::create(path).unwrap());
        let opts = SimpleFileOptions::default().compression_method(method);
        for (name, data) in entries {
            w.start_file(*name, opts).unwrap();
            w.write_all(data).unwrap();
        }
        w.finish().unwrap();
    }

    struct Case {
        _tmp: tempfile::TempDir,
        archive: PathBuf,
        dest: PathBuf,
    }

    fn case(entries: &[(&str, &[u8])]) -> Case {
        let tmp = tempfile::tempdir().unwrap();
        let archive = tmp.path().join("lesson.nwlesson");
        build_zip(&archive, entries, CompressionMethod::Deflated);
        let dest = tmp.path().join("out");
        Case { _tmp: tmp, archive, dest }
    }

    fn open(c: &Case) -> Result<OpenedPackage, PackageError> {
        open_package(&c.archive, &c.dest, rules())
    }

    fn details(c: &Case) -> String {
        let err = open(c).unwrap_err();
        assert!(!c.dest.exists(), "destination must be cleaned up on failure");
        format!("{} {}", err.message, err.details.join(" | "))
    }

    #[derive(Deserialize)]
    struct PathCases {
        valid: Vec<String>,
        invalid: Vec<String>,
    }

    #[test]
    fn path_rules_match_shared_fixture() {
        let cases: PathCases =
            serde_json::from_str(include_str!("../../tests/fixtures/package-paths.json")).unwrap();
        for p in &cases.valid {
            assert!(check_entry_path(p, rules()).is_ok(), "should be valid: {p:?}");
        }
        for p in &cases.invalid {
            assert!(check_entry_path(p, rules()).is_err(), "should be invalid: {p:?}");
        }
    }

    #[test]
    fn opens_a_valid_package() {
        let c = case(&[("lesson.json", MANIFEST.as_bytes()), ("images/a.png", PNG), ("scenes/s.svg", b"<svg/>")]);
        let pkg = open(&c).unwrap();
        assert_eq!(pkg.manifest_json, MANIFEST);
        assert_eq!(pkg.files.len(), 3);
        assert_eq!(pkg.files["images/a.png"].mime, "image/png");
        assert!(pkg.files["scenes/s.svg"].path.starts_with(&c.dest));
        assert_eq!(fs::read(&pkg.files["images/a.png"].path).unwrap(), PNG);
    }

    #[test]
    fn opens_the_committed_sample_package() {
        // Packed by tools/nwlesson.ts: proves the TS writer and Rust reader agree.
        let tmp = tempfile::tempdir().unwrap();
        let sample = Path::new(env!("CARGO_MANIFEST_DIR")).join("../lessons/build/packet-travel.nwlesson");
        let pkg = open_package(&sample, &tmp.path().join("out"), rules()).unwrap();
        assert!(pkg.manifest_json.contains("How Data Packets Travel Through a Network"));
    }

    #[test]
    fn rejects_wrong_extension_and_non_zip() {
        let tmp = tempfile::tempdir().unwrap();
        let zip_named = tmp.path().join("lesson.zip");
        build_zip(&zip_named, &[("lesson.json", MANIFEST.as_bytes())], CompressionMethod::Stored);
        assert!(open_package(&zip_named, &tmp.path().join("o1"), rules()).unwrap_err().message.contains(".nwlesson"));

        let junk = tmp.path().join("junk.nwlesson");
        fs::write(&junk, b"not a zip at all").unwrap();
        assert!(open_package(&junk, &tmp.path().join("o2"), rules()).unwrap_err().message.contains("not a valid"));
    }

    #[test]
    fn rejects_missing_manifest() {
        assert!(details(&case(&[("images/a.png", PNG)])).contains("lesson.json is missing"));
    }

    #[test]
    fn rejects_path_traversal_and_absolute_paths() {
        let d = details(&case(&[
            ("lesson.json", MANIFEST.as_bytes()),
            ("../evil.svg", b"<svg/>"),
            ("scenes/../../evil.svg", b"<svg/>"),
            ("/etc/evil.svg", b"<svg/>"),
        ]));
        assert!(d.contains("../evil.svg"));
        assert!(d.contains("scenes/../../evil.svg"));
        assert!(d.contains("/etc/evil.svg"));
    }

    #[test]
    fn rejects_unsupported_files() {
        let d = details(&case(&[
            ("lesson.json", MANIFEST.as_bytes()),
            ("scenes/page.html", b"<html>"),
            ("assets/app.js", b"alert(1)"),
            ("readme.md", b"hi"),
        ]));
        assert!(d.contains("page.html") && d.contains("app.js") && d.contains("readme.md"));
    }

    #[test]
    fn rejects_case_insensitive_duplicates() {
        let d = details(&case(&[("lesson.json", MANIFEST.as_bytes()), ("images/a.png", PNG), ("images/A.png", PNG)]));
        assert!(d.contains("duplicate"));
    }

    #[test]
    fn rejects_zip_bombs() {
        let zeros = vec![0u8; 4 * 1024 * 1024];
        let d = details(&case(&[("lesson.json", MANIFEST.as_bytes()), ("scenes/bomb.svg", &zeros)]));
        assert!(d.contains("ZIP bomb"), "{d}");
    }

    #[test]
    fn rejects_oversized_entries_and_too_many_entries() {
        let mut small = rules().clone();
        small.max_entry_bytes = 10;
        small.max_entries = 2;
        let c = case(&[("lesson.json", MANIFEST.as_bytes()), ("images/a.png", PNG)]);
        let err = open_package(&c.archive, &c.dest, &small).unwrap_err();
        assert!(err.details.iter().any(|d| d.contains("exceeds")));

        let c = case(&[("lesson.json", b"{}"), ("images/a.png", PNG), ("images/b.png", PNG)]);
        let err = open_package(&c.archive, &c.dest, &small).unwrap_err();
        assert!(err.message.contains("entries"));
    }

    #[test]
    fn rejects_oversized_archive() {
        let mut small = rules().clone();
        small.max_archive_bytes = 50;
        let c = case(&[("lesson.json", MANIFEST.as_bytes())]);
        assert!(open_package(&c.archive, &c.dest, &small).unwrap_err().message.contains("maximum"));
    }

    #[test]
    fn rejects_content_that_does_not_match_its_extension() {
        let d = details(&case(&[("lesson.json", MANIFEST.as_bytes()), ("images/a.png", b"<html>not a png")]));
        assert!(d.contains("does not match"), "{d}");
    }

    #[test]
    fn rejects_invalid_manifest_json() {
        assert!(details(&case(&[("lesson.json", b"{nope")])).contains("not valid JSON"));
    }

    #[test]
    fn ignores_macos_metadata() {
        let c = case(&[("lesson.json", MANIFEST.as_bytes()), ("__MACOSX/._lesson.json", b"x"), ("images/.DS_Store", b"x")]);
        assert_eq!(open(&c).unwrap().files.len(), 1);
    }

    #[test]
    fn rejects_symlinks() {
        let tmp = tempfile::tempdir().unwrap();
        let archive = tmp.path().join("l.nwlesson");
        let mut w = zip::ZipWriter::new(File::create(&archive).unwrap());
        let opts = SimpleFileOptions::default();
        w.start_file("lesson.json", opts).unwrap();
        w.write_all(MANIFEST.as_bytes()).unwrap();
        w.add_symlink("images/link.png", "/etc/passwd", opts).unwrap();
        w.finish().unwrap();
        let err = open_package(&archive, &tmp.path().join("o"), rules()).unwrap_err();
        assert!(err.details.iter().any(|d| d.contains("symbolic link")), "{err:?}");
    }
}
