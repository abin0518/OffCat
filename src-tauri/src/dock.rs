// Keep the WebView2 surface stable. Windows clips both painting and hit testing.
#[tauri::command]
pub fn dock_region(
    window: tauri::WebviewWindow,
    clip: Option<[i32; 4]>,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::ffi::c_void;
        type Handle = *mut c_void;
        #[link(name = "user32")]
        extern "system" {
            fn SetWindowRgn(hwnd: Handle, region: Handle, redraw: i32) -> i32;
        }
        #[link(name = "gdi32")]
        extern "system" {
            fn CreateRectRgn(left: i32, top: i32, right: i32, bottom: i32) -> Handle;
            fn DeleteObject(object: Handle) -> i32;
        }
        let hwnd = window.hwnd().map_err(super::err)?;
        let region = if let Some([x, y, right, bottom]) = clip {
            if x < 0 || y < 0 || x >= right || y >= bottom {
                return Err("Invalid tab bounds".into());
            }
            // SAFETY: the region is defined in local physical pixels.
            let r = unsafe { CreateRectRgn(x, y, right, bottom) };
            if r.is_null() {
                return Err(std::io::Error::last_os_error().to_string());
            }
            r
        } else {
            std::ptr::null_mut()
        };
        // SAFETY: the system takes ownership only on success. NULL removes clipping.
        if unsafe { SetWindowRgn(hwnd.0, region, 1) } == 0 {
            let error = std::io::Error::last_os_error().to_string();
            if !region.is_null() {
                unsafe { DeleteObject(region); }
            }
            return Err(error);
        }
    }
    Ok(())
}
