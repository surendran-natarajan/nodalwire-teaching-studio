//! Desktop shell for NodalWire Teaching Studio.
//!
//! Responsibilities (everything else lives in the web UI):
//! - Lesson packages: open via dialog, menu, drag-and-drop, Finder
//!   double-click or the recent list; validate and extract (`package`);
//!   track the open lesson (`session`); serve its assets over the
//!   `nwlesson://` protocol (`assets`). The UI never reads files itself.
//! - Native menu: File → Open Lesson… / Close Lesson, Help → Keyboard Shortcuts.
//! - `set_window_theme`: match the macOS title bar to the app theme.

mod assets;
mod package;
mod session;

use serde::Serialize;
use session::{LessonPayload, Session};
use std::path::PathBuf;
use tauri::{
    menu::{Menu, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu},
    window::Color,
    AppHandle, DragDropEvent, Emitter, Manager, RunEvent, Runtime, Theme, WebviewWindow, WindowEvent,
};
use tauri_plugin_dialog::DialogExt;

const MENU_SHOW_SHORTCUTS: &str = "show-shortcuts";
const MENU_OPEN_LESSON: &str = "open-lesson";
const MENU_CLOSE_LESSON: &str = "close-lesson";

fn find_submenu<R: Runtime>(menu: &Menu<R>, title: &str) -> tauri::Result<Option<Submenu<R>>> {
    for item in menu.items()? {
        if let MenuItemKind::Submenu(sub) = item {
            if sub.text()? == title {
                return Ok(Some(sub));
            }
        }
    }
    Ok(None)
}

fn build_menu<R: Runtime>(app: &tauri::App<R>) -> tauri::Result<Menu<R>> {
    let menu = Menu::default(app.handle())?;

    let open = MenuItem::with_id(app, MENU_OPEN_LESSON, "Open Lesson…", true, Some("CmdOrCtrl+O"))?;
    let close = MenuItem::with_id(app, MENU_CLOSE_LESSON, "Close Lesson", true, Some("CmdOrCtrl+Shift+W"))?;
    let separator = PredefinedMenuItem::separator(app)?;
    match find_submenu(&menu, "File")? {
        Some(file) => file.prepend_items(&[&open, &close, &separator])?,
        None => menu.insert(&Submenu::with_items(app, "File", true, &[&open, &close])?, 1)?,
    }

    let shortcuts = MenuItem::with_id(app, MENU_SHOW_SHORTCUTS, "Keyboard Shortcuts", true, Some("CmdOrCtrl+/"))?;
    match find_submenu(&menu, "Help")? {
        Some(help) => help.append(&shortcuts)?,
        None => menu.append(&Submenu::with_items(app, "Help", true, &[&shortcuts])?)?,
    }
    Ok(menu)
}

/// Show the native open dialog (blocking) and load the chosen package.
fn pick_and_load<R: Runtime>(app: &AppHandle<R>) {
    let picked = app
        .dialog()
        .file()
        .set_title("Open Lesson")
        .add_filter("NodalWire Lesson", &["nwlesson"])
        .blocking_pick_file();
    if let Some(path) = picked.and_then(|p| p.into_path().ok()) {
        session::load(app, path);
    }
}

fn load_in_background<R: Runtime>(app: &AppHandle<R>, path: PathBuf) {
    let app = app.clone();
    std::thread::spawn(move || session::load(&app, path));
}

// ---------- Commands ----------

#[tauri::command]
fn open_lesson_dialog(app: AppHandle) {
    std::thread::spawn(move || pick_and_load(&app));
}

#[tauri::command]
fn current_lesson(state: tauri::State<'_, Session>) -> Option<LessonPayload> {
    state.current_payload()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RecentView {
    index: usize,
    title: String,
    file_name: String,
    folder: String,
}

#[tauri::command]
fn recent_lessons(app: AppHandle) -> Vec<RecentView> {
    session::read_recent(&app)
        .into_iter()
        .enumerate()
        .map(|(index, r)| {
            let path = PathBuf::from(&r.path);
            RecentView {
                index,
                title: r.title,
                file_name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
                folder: path.parent().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default(),
            }
        })
        .collect()
}

#[tauri::command]
fn open_recent_lesson(app: AppHandle, index: usize) {
    std::thread::spawn(move || session::open_recent(&app, index));
}

#[tauri::command]
fn close_lesson(app: AppHandle) {
    session::close(&app);
}

/// Match the native title bar to the app theme. On macOS the title bar is
/// drawn over the window background, so both the appearance and the
/// background colour must change; doing only one leaves it dark or grey.
/// Colours match `--bg-app` in src/styles/app.css.
#[tauri::command]
fn set_window_theme(window: WebviewWindow, theme: String) -> Result<(), String> {
    let (appearance, background) = match theme.as_str() {
        "dark" => (Theme::Dark, Color(0x0b, 0x0e, 0x13, 0xff)),
        "light" => (Theme::Light, Color(0xe9, 0xec, 0xf0, 0xff)),
        other => return Err(format!("unknown theme: {other}")),
    };
    window.set_theme(Some(appearance)).map_err(|e| e.to_string())?;
    window.set_background_color(Some(background)).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Session::default())
        .register_asynchronous_uri_scheme_protocol("nwlesson", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            std::thread::spawn(move || {
                let package = app.state::<Session>().current_package();
                let response = assets::respond(&request, package.as_deref());
                // Set NWLESSON_DEBUG_ASSETS=1 to log asset requests (troubleshooting media).
                if std::env::var_os("NWLESSON_DEBUG_ASSETS").is_some() {
                    eprintln!(
                        "[nwlesson] {} {} range={:?} -> {} ({} bytes)",
                        request.method(),
                        request.uri(),
                        request.headers().get("range"),
                        response.status(),
                        response.body().len()
                    );
                }
                responder.respond(response);
            });
        })
        .setup(|app| {
            session::clear_stale_cache(app.handle());
            let menu = build_menu(app)?;
            app.set_menu(menu)?;
            Ok(())
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            MENU_SHOW_SHORTCUTS => {
                let _ = app.emit(MENU_SHOW_SHORTCUTS, ());
            }
            MENU_OPEN_LESSON => {
                let app = app.clone();
                std::thread::spawn(move || pick_and_load(&app));
            }
            MENU_CLOSE_LESSON => session::close(app),
            _ => {}
        })
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                if let Some(path) = paths.first() {
                    load_in_background(window.app_handle(), path.clone());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            open_lesson_dialog,
            current_lesson,
            recent_lessons,
            open_recent_lesson,
            close_lesson,
            set_window_theme
        ])
        .build(tauri::generate_context!())
        .expect("error while building NodalWire Teaching Studio");

    app.run(|app, event| match event {
        // Finder double-click / "Open With" on a .nwlesson file.
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => {
            if let Some(path) = urls.iter().find_map(|u| u.to_file_path().ok()) {
                load_in_background(app, path);
            }
        }
        RunEvent::Exit => session::clear_own_cache(app),
        _ => {}
    });
}
