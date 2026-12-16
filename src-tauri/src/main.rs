#![windows_subsystem = "windows"]
mod dock;
mod pointer;
mod store;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_window_state::StateFlags;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
#[tauri::command]
fn database(app: AppHandle, data: Option<String>) -> Result<Option<String>, String> {
    let dir = app.path().app_local_data_dir().map_err(err)?;
    std::fs::create_dir_all(&dir).map_err(err)?;
    store::access(&dir.join("offcat.sqlite"), data).map_err(err)
}
#[tauri::command]
fn startup(app: AppHandle, enable: Option<bool>) -> Result<bool, String> {
    let auto = app.autolaunch();
    if let Some(v) = enable {
        if v { auto.enable() } else { auto.disable() }.map_err(err)?;
    }
    auto.is_enabled().map_err(err)
}
#[tauri::command]
async fn backup(data: Option<String>) -> Result<Option<String>, String> {
    let dialog = rfd::AsyncFileDialog::new().add_filter("JSON", &["json"]);
    if let Some(body) = data {
        if let Some(f) = dialog.set_file_name("OffCat.json").save_file().await {
            std::fs::write(f.path(), body).map_err(err)?;
        }
    } else if let Some(f) = dialog.pick_file().await {
        if std::fs::metadata(f.path()).map_err(err)?.len() > 10485760 {
            return Err("备份文件过大".into());
        }
        return std::fs::read_to_string(f.path()).map(Some).map_err(err);
    }
    Ok(None)
}
fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.emit("offcat-expand", ());
        let _ = w.set_focus();
    }
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::POSITION | StateFlags::SIZE)
                .build(),
        )
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .app_name("OffCat")
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            database,
            startup,
            backup,
            dock::dock_bounds,
            pointer::pointer_state
        ])
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "显示下班了吗？", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("下班了吗？")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "open" => show(app),
                    "quit" => app.exit(0),
                    _ => (),
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show(tray.app_handle())
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|w, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if w.hide().is_ok() {
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("OffCat startup failed")
}
