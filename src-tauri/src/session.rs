//! The open lesson and the recent-lessons list.
//!
//! Every way of opening a lesson (dialog, menu, drag-and-drop, Finder
//! double-click, recent list) ends in [`load`], which validates and extracts
//! the package and then notifies the UI with events:
//!
//! - `lesson-loading`     { fileName }
//! - `lesson-loaded`      LessonPayload
//! - `lesson-load-failed` { fileName, error }
//! - `lesson-closed`
//!
//! A failed load leaves the currently open lesson untouched.

use crate::package::{self, OpenedPackage, PackageError};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use tauri::{AppHandle, Emitter, Manager, Runtime};

pub const EVENT_LOADING: &str = "lesson-loading";
pub const EVENT_LOADED: &str = "lesson-loaded";
pub const EVENT_FAILED: &str = "lesson-load-failed";
pub const EVENT_CLOSED: &str = "lesson-closed";

const MAX_RECENT: usize = 8;
const RECENT_FILE: &str = "recent-lessons.json";
const CACHE_DIR: &str = "open-lessons";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LessonPayload {
    /// Increases with every successful load; the UI keys its state on it.
    pub load_id: u64,
    pub file_name: String,
    pub path: String,
    /// Raw manifest JSON. The UI validates it with parseLessonManifest().
    pub manifest: serde_json::Value,
    pub asset_count: usize,
    /// Every file path in the package, sorted (for reference checks in the UI).
    pub files: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadFailed {
    pub file_name: String,
    pub error: PackageError,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RecentLesson {
    pub path: String,
    pub title: String,
}

pub struct Session {
    current: Mutex<Option<(Arc<OpenedPackage>, LessonPayload)>>,
    load_lock: Mutex<()>,
    next_id: AtomicU64,
    /// Name of this launch's cache folder. Each launch extracts into its own
    /// folder so start-up cleanup can never delete a lesson that macOS asked
    /// us to open while the app was still starting.
    launch: String,
}

impl Default for Session {
    fn default() -> Self {
        let started = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or_default();
        Self {
            current: Mutex::default(),
            load_lock: Mutex::default(),
            next_id: AtomicU64::default(),
            launch: format!("{}-{started}", std::process::id()),
        }
    }
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl Session {
    pub fn current_package(&self) -> Option<Arc<OpenedPackage>> {
        lock(&self.current).as_ref().map(|(pkg, _)| Arc::clone(pkg))
    }

    pub fn current_payload(&self) -> Option<LessonPayload> {
        lock(&self.current).as_ref().map(|(_, payload)| payload.clone())
    }
}

fn cache_root<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path().app_cache_dir().ok().map(|d| d.join(CACHE_DIR))
}

fn launch_dir<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    cache_root(app).map(|root| root.join(&app.state::<Session>().launch))
}

/// Remove lessons extracted by earlier launches (called at start-up).
pub fn clear_stale_cache<R: Runtime>(app: &AppHandle<R>) {
    let Some(root) = cache_root(app) else { return };
    let own = app.state::<Session>().launch.clone();
    if let Ok(entries) = fs::read_dir(&root) {
        for entry in entries.flatten() {
            if entry.file_name().to_string_lossy() != own {
                let _ = fs::remove_dir_all(entry.path());
            }
        }
    }
}

/// Remove this launch's extracted lessons (called at exit).
pub fn clear_own_cache<R: Runtime>(app: &AppHandle<R>) {
    if let Some(dir) = launch_dir(app) {
        let _ = fs::remove_dir_all(dir);
    }
}

fn file_name_of(path: &Path) -> String {
    path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
}

fn fail<R: Runtime>(app: &AppHandle<R>, file_name: String, error: PackageError) {
    let _ = app.emit(EVENT_FAILED, LoadFailed { file_name, error });
}

/// Validate, extract and open a lesson package. Blocking: call off the main thread.
pub fn load<R: Runtime>(app: &AppHandle<R>, path: PathBuf) {
    let session = app.state::<Session>();
    let _guard = lock(&session.load_lock);
    let file_name = file_name_of(&path);
    let _ = app.emit(EVENT_LOADING, serde_json::json!({ "fileName": file_name }));

    let Some(root) = launch_dir(app) else {
        return fail(app, file_name, PackageError { message: "Cannot locate the app cache folder.".into(), details: vec![] });
    };
    let load_id = session.next_id.fetch_add(1, Ordering::SeqCst) + 1;
    let dest = root.join(load_id.to_string());
    let _ = fs::remove_dir_all(&dest);

    match package::open_package(&path, &dest, package::rules()) {
        Ok(pkg) => {
            let manifest: serde_json::Value = serde_json::from_str(&pkg.manifest_json).unwrap_or_default();
            let title = manifest.get("title").and_then(|t| t.as_str()).unwrap_or(&file_name).to_owned();
            let payload = LessonPayload {
                load_id,
                file_name,
                path: path.to_string_lossy().into_owned(),
                manifest,
                asset_count: pkg.files.len().saturating_sub(1),
                files: {
                    let mut files: Vec<String> = pkg.files.keys().cloned().collect();
                    files.sort();
                    files
                },
            };
            let previous = lock(&session.current).replace((Arc::new(pkg), payload.clone()));
            if let Some((old, _)) = previous {
                let _ = fs::remove_dir_all(&old.dir);
            }
            remember_recent(app, &path, &title);
            let _ = app.emit(EVENT_LOADED, payload);
        }
        Err(error) => fail(app, file_name, error),
    }
}

pub fn close<R: Runtime>(app: &AppHandle<R>) {
    let session = app.state::<Session>();
    let _guard = lock(&session.load_lock);
    if let Some((old, _)) = lock(&session.current).take() {
        let _ = fs::remove_dir_all(&old.dir);
    }
    let _ = app.emit(EVENT_CLOSED, ());
}

// ---------- Recent lessons ----------

fn recent_file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join(RECENT_FILE))
}

pub fn read_recent<R: Runtime>(app: &AppHandle<R>) -> Vec<RecentLesson> {
    recent_file(app)
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn write_recent<R: Runtime>(app: &AppHandle<R>, list: &[RecentLesson]) {
    if let Some(path) = recent_file(app) {
        if let Some(dir) = path.parent() {
            let _ = fs::create_dir_all(dir);
        }
        if let Ok(text) = serde_json::to_string_pretty(list) {
            let _ = fs::write(path, text);
        }
    }
}

/// Most recent first, no duplicates, at most `max` entries.
pub fn updated_recent(mut list: Vec<RecentLesson>, entry: RecentLesson, max: usize) -> Vec<RecentLesson> {
    list.retain(|r| r.path != entry.path);
    list.insert(0, entry);
    list.truncate(max);
    list
}

fn remember_recent<R: Runtime>(app: &AppHandle<R>, path: &Path, title: &str) {
    let path = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let entry = RecentLesson { path: path.to_string_lossy().into_owned(), title: title.chars().take(200).collect() };
    write_recent(app, &updated_recent(read_recent(app), entry, MAX_RECENT));
}

/// Open the recent entry at `index`; entries whose file is gone are removed.
pub fn open_recent<R: Runtime>(app: &AppHandle<R>, index: usize) {
    let mut list = read_recent(app);
    let Some(entry) = list.get(index).cloned() else { return };
    let path = PathBuf::from(&entry.path);
    if !path.is_file() {
        list.remove(index);
        write_recent(app, &list);
        return fail(
            app,
            file_name_of(&path),
            PackageError { message: "This lesson file no longer exists. It was removed from Recent.".into(), details: vec![] },
        );
    }
    load(app, path);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn r(path: &str) -> RecentLesson {
        RecentLesson { path: path.into(), title: path.into() }
    }

    #[test]
    fn recent_list_is_most_recent_first_without_duplicates() {
        let list = updated_recent(vec![r("a"), r("b"), r("c")], r("b"), 8);
        assert_eq!(list, vec![r("b"), r("a"), r("c")]);
    }

    #[test]
    fn recent_list_is_capped() {
        let list = updated_recent(vec![r("a"), r("b")], r("c"), 2);
        assert_eq!(list, vec![r("c"), r("a")]);
    }
}
