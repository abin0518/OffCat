// Native move/resize loops can swallow the WebView's pointer-up event.
#[cfg(windows)]
fn pressed() -> bool {
    #[link(name = "user32")]
    extern "system" {
        fn GetAsyncKeyState(key: i32) -> i16;
    }
    // SAFETY: these are the Win32 virtual keys for the three mouse buttons.
    [1, 2, 4]
        .iter()
        .any(|&key| unsafe { GetAsyncKeyState(key) < 0 })
}
#[cfg(not(windows))]
fn pressed() -> bool {
    false
}

#[tauri::command]
pub async fn pointer_state(
    window: tauri::WebviewWindow,
) -> Result<(bool, bool, bool, f64, f64), String> {
    if !window.is_visible().map_err(super::err)? {
        return Ok((false, false, false, 0., 0.));
    }
    let down = pressed();
    let p = window.cursor_position().map_err(super::err)?;
    let pos = window.outer_position().map_err(super::err)?;
    let size = window.outer_size().map_err(super::err)?;
    let x = p.x - pos.x as f64;
    let y = p.y - pos.y as f64;
    Ok((
        true,
        x >= 0. && y >= 0. && x < size.width as f64 && y < size.height as f64,
        down,
        p.x,
        p.y,
    ))
}
