// Commit both bounds together so the old tab never moves across the desktop.
#[tauri::command]
pub fn dock_bounds(
    window: tauri::WebviewWindow,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        #[link(name = "user32")]
        extern "system" {
            fn SetWindowPos(hwnd: *mut std::ffi::c_void, after: *mut std::ffi::c_void,
                x: i32, y: i32, width: i32, height: i32, flags: u32) -> i32;
        }
        let hwnd = window.hwnd().map_err(super::err)?;
        // SAFETY: Tauri owns this window. SWP_NOZORDER | SWP_NOACTIVATE
        // ignores the null insertion handle and preserves the current focus.
        if unsafe { SetWindowPos(hwnd.0, std::ptr::null_mut(), x, y, width, height, 0x14) } == 0 {
            return Err(std::io::Error::last_os_error().to_string());
        }
    }
    #[cfg(not(windows))]
    {
        window.set_size(tauri::PhysicalSize::new(width as u32, height as u32)).map_err(super::err)?;
        window.set_position(tauri::PhysicalPosition::new(x, y)).map_err(super::err)?;
    }
    Ok(())
}
