//! `nwlesson://` protocol: serves assets of the currently open lesson.
//!
//! Security model: a request path is percent-decoded and looked up as an
//! exact key in the validated package's file map. No file-system path is
//! ever built from the URL, so traversal (`..`, encoded slashes, absolute
//! paths) can only produce a 404. Responses carry `nosniff` and a locked-down
//! CSP so an SVG can never run script even if opened as a document.
//!
//! Single byte ranges are supported so `<video>` can seek in large files.

use crate::package::OpenedPackage;
use percent_encoding::percent_decode_str;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use tauri::http::{header, Method, Request, Response, StatusCode};

/// Largest slice returned for one range request (the client asks again).
const MAX_RANGE_CHUNK: u64 = 8 * 1024 * 1024;
/// Largest file returned whole when no range is requested.
const MAX_FULL_RESPONSE: u64 = 64 * 1024 * 1024;

fn empty(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CACHE_CONTROL, "no-store")
        // Without this, fetch() reports every error as an opaque network failure.
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(Vec::new())
        .expect("static response")
}

/// Parse a single `bytes=` range against a file of `size` bytes.
/// Returns inclusive (start, end), or Err(()) if unsatisfiable.
pub fn parse_range(value: &str, size: u64) -> Result<(u64, u64), ()> {
    let spec = value.trim().strip_prefix("bytes=").ok_or(())?;
    if spec.contains(',') || size == 0 {
        return Err(());
    }
    let (start, end) = spec.split_once('-').ok_or(())?;
    let (start, end) = match (start.trim(), end.trim()) {
        ("", suffix) => {
            let n: u64 = suffix.parse().map_err(|_| ())?;
            if n == 0 {
                return Err(());
            }
            (size.saturating_sub(n), size - 1)
        }
        (s, "") => (s.parse().map_err(|_| ())?, size - 1),
        (s, e) => (s.parse().map_err(|_| ())?, e.parse::<u64>().map_err(|_| ())?.min(size - 1)),
    };
    if start > end || start >= size {
        return Err(());
    }
    Ok((start, end))
}

/// Build the response for one protocol request.
pub fn respond(request: &Request<Vec<u8>>, package: Option<&OpenedPackage>) -> Response<Vec<u8>> {
    if request.method() != Method::GET && request.method() != Method::HEAD {
        return empty(StatusCode::METHOD_NOT_ALLOWED);
    }
    let Some(package) = package else {
        return empty(StatusCode::NOT_FOUND);
    };
    let raw = request.uri().path().trim_start_matches('/');
    let Ok(key) = percent_decode_str(raw).decode_utf8() else {
        return empty(StatusCode::NOT_FOUND);
    };
    let Some(file) = package.files.get(key.as_ref()) else {
        return empty(StatusCode::NOT_FOUND);
    };

    let size = file.size;
    let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok());
    let (status, start, end) = match range {
        Some(value) => match parse_range(value, size) {
            Ok((s, e)) => (StatusCode::PARTIAL_CONTENT, s, e.min(s + MAX_RANGE_CHUNK - 1)),
            Err(()) => {
                return Response::builder()
                    .status(StatusCode::RANGE_NOT_SATISFIABLE)
                    .header(header::CONTENT_RANGE, format!("bytes */{size}"))
                    .body(Vec::new())
                    .expect("static response");
            }
        },
        None if size > MAX_FULL_RESPONSE => (StatusCode::PARTIAL_CONTENT, 0, MAX_RANGE_CHUNK.min(size) - 1),
        None => (StatusCode::OK, 0, size.saturating_sub(1)),
    };
    let len = if size == 0 { 0 } else { end - start + 1 };

    let mut body = Vec::new();
    if request.method() == Method::GET && len > 0 {
        let read = File::open(&file.path).and_then(|mut f| {
            f.seek(SeekFrom::Start(start))?;
            f.take(len).read_to_end(&mut body)
        });
        if read.is_err() {
            return empty(StatusCode::INTERNAL_SERVER_ERROR);
        }
    }

    let mut builder = Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, &file.mime)
        .header(header::CONTENT_LENGTH, len.to_string())
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CACHE_CONTROL, "no-store")
        // The app page (tauri://localhost) fetches scene SVGs from this scheme.
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header("X-Content-Type-Options", "nosniff")
        .header(header::CONTENT_SECURITY_POLICY, "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    if status == StatusCode::PARTIAL_CONTENT {
        builder = builder.header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{size}"));
    }
    builder.body(body).expect("valid response")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::package::PackageFile;
    use std::collections::HashMap;

    fn package(dir: &std::path::Path) -> OpenedPackage {
        let path = dir.join("a.png");
        std::fs::write(&path, b"0123456789").unwrap();
        let mut files = HashMap::new();
        files.insert("images/a.png".to_string(), PackageFile { path, mime: "image/png".into(), size: 10 });
        files.insert(
            "scenes/my file.svg".to_string(),
            PackageFile { path: dir.join("missing.svg"), mime: "image/svg+xml".into(), size: 0 },
        );
        OpenedPackage { manifest_json: "{}".into(), dir: dir.to_path_buf(), files }
    }

    fn get(uri: &str, range: Option<&str>) -> Request<Vec<u8>> {
        let mut b = Request::builder().method("GET").uri(uri);
        if let Some(r) = range {
            b = b.header("Range", r);
        }
        b.body(Vec::new()).unwrap()
    }

    #[test]
    fn serves_a_known_asset() {
        let tmp = tempfile::tempdir().unwrap();
        let pkg = package(tmp.path());
        let res = respond(&get("nwlesson://localhost/images/a.png", None), Some(&pkg));
        assert_eq!(res.status(), StatusCode::OK);
        assert_eq!(res.body(), b"0123456789");
        assert_eq!(res.headers()["content-type"], "image/png");
        assert_eq!(res.headers()["x-content-type-options"], "nosniff");
    }

    #[test]
    fn unknown_and_traversal_paths_are_404() {
        let tmp = tempfile::tempdir().unwrap();
        let pkg = package(tmp.path());
        for uri in [
            "nwlesson://localhost/images/b.png",
            "nwlesson://localhost/../a.png",
            "nwlesson://localhost/images/..%2fa.png",
            "nwlesson://localhost/%2Fetc%2Fpasswd",
            "nwlesson://localhost/lesson.json",
        ] {
            assert_eq!(respond(&get(uri, None), Some(&pkg)).status(), StatusCode::NOT_FOUND, "{uri}");
        }
    }

    #[test]
    fn nothing_is_served_without_an_open_lesson() {
        assert_eq!(respond(&get("nwlesson://localhost/images/a.png", None), None).status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn rejects_non_get_methods() {
        let tmp = tempfile::tempdir().unwrap();
        let pkg = package(tmp.path());
        let req = Request::builder().method("POST").uri("nwlesson://localhost/images/a.png").body(Vec::new()).unwrap();
        assert_eq!(respond(&req, Some(&pkg)).status(), StatusCode::METHOD_NOT_ALLOWED);
    }

    #[test]
    fn serves_byte_ranges() {
        let tmp = tempfile::tempdir().unwrap();
        let pkg = package(tmp.path());
        let res = respond(&get("nwlesson://localhost/images/a.png", Some("bytes=2-4")), Some(&pkg));
        assert_eq!(res.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(res.body(), b"234");
        assert_eq!(res.headers()["content-range"], "bytes 2-4/10");
        let res = respond(&get("nwlesson://localhost/images/a.png", Some("bytes=20-")), Some(&pkg));
        assert_eq!(res.status(), StatusCode::RANGE_NOT_SATISFIABLE);
    }

    #[test]
    fn decodes_percent_encoded_names() {
        let tmp = tempfile::tempdir().unwrap();
        let pkg = package(tmp.path());
        // Key exists (size 0), so it resolves rather than 404s.
        let res = respond(&get("nwlesson://localhost/scenes/my%20file.svg", None), Some(&pkg));
        assert_eq!(res.status(), StatusCode::OK);
    }

    #[test]
    fn parses_ranges() {
        assert_eq!(parse_range("bytes=0-0", 10), Ok((0, 0)));
        assert_eq!(parse_range("bytes=5-", 10), Ok((5, 9)));
        assert_eq!(parse_range("bytes=-3", 10), Ok((7, 9)));
        assert_eq!(parse_range("bytes=8-100", 10), Ok((8, 9)));
        assert!(parse_range("bytes=5-2", 10).is_err());
        assert!(parse_range("bytes=0-1,3-4", 10).is_err());
        assert!(parse_range("items=0-1", 10).is_err());
    }
}
