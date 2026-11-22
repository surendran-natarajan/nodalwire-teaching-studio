//! Desktop shell for NodalWire Teaching Studio.
//!
//! The window and fullscreen are driven through Tauri's built-in window API
//! (permissions in `capabilities/default.json`). Native additions:
//! - Help → Keyboard Shortcuts menu item, which asks the UI to open its
//!   shortcuts panel;
//! - `set_window_theme`, which matches the macOS title bar to the app theme.
//! Native package I/O arrives in Phase 2.

use tauri::{
    menu::{Menu, MenuItem, MenuItemKind, Submenu},
    window::Color,
    Emitter, Theme, WebviewWindow,
};

const SHOW_SHORTCUTS: &str = "show-shortcuts";

fn build_menu<R: tauri::Runtime>(app: &tauri::App<R>) -> tauri::Result<Menu<R>> {
    let menu = Menu::default(app.handle())?;
    let shortcuts = MenuItem::with_id(
        app,
        SHOW_SHORTCUTS,
        "Keyboard Shortcuts",
        true,
        Some("CmdOrCtrl+/"),
    )?;

    let mut help = None;
    for item in menu.items()? {
        if let MenuItemKind::Submenu(sub) = item {
            if sub.text()? == "Help" {
                help = Some(sub);
            }
        }
    }
    match help {
        Some(sub) => sub.append(&shortcuts)?,
        None => menu.append(&Submenu::with_items(app, "Help", true, &[&shortcuts])?)?,
    }
    Ok(menu)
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
    window
        .set_background_color(Some(background))
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let menu = build_menu(app)?;
            app.set_menu(menu)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![set_window_theme])
        .on_menu_event(|app, event| {
            if event.id() == SHOW_SHORTCUTS {
                let _ = app.emit(SHOW_SHORTCUTS, ());
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running NodalWire Teaching Studio");
}
