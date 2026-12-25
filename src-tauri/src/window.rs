//! The app's only window, which has the mode of the page also where the page is not drawn.

use tauri::utils::config::Color;
use tauri::{Manager, Runtime, Theme, WebviewWindow, WebviewWindowBuilder};

use crate::look::Mode;

const LABEL: &str = "main";

/// What the window is filled with before the page is drawn, and at its edges while it is resized. The same as
/// `--color-canvas` in `src/theme.css`.
fn background(mode: Mode) -> Color {
    match mode {
        Mode::Dark => Color(0x0a, 0x0a, 0x0a, 0xff),
        Mode::Light => Color(0xf7, 0xf7, 0xf7, 0xff),
    }
}

/// Decides about the parts that the system draws, such as lists of options.
fn system_theme(mode: Mode) -> Theme {
    match mode {
        Mode::Dark => Theme::Dark,
        Mode::Light => Theme::Light,
    }
}

/// Opens the window as `tauri.conf.json` describes it, in a mode from the first moment.
pub fn open_window<R: Runtime, M: Manager<R>>(app: &M, mode: Mode) -> Result<(), tauri::Error> {
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == LABEL)
        .ok_or(tauri::Error::WindowNotFound)?;
    WebviewWindowBuilder::from_config(app, config)?
        .background_color(background(mode))
        .theme(Some(system_theme(mode)))
        // `public/mark-mode.js` uses it before the page is drawn. There is nothing to mark yet when this runs
        .initialization_script(format!("window.POCKET_MODE = \"{}\";", mode.key()))
        .build()?;
    Ok(())
}

/// Gives the open window another mode.
pub fn change_window_mode<R: Runtime>(
    window: &WebviewWindow<R>,
    mode: Mode,
) -> Result<(), tauri::Error> {
    window.set_background_color(Some(background(mode)))?;
    window.set_theme(Some(system_theme(mode)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_window_has_the_same_background_as_the_page_in_each_mode() {
        let css = include_str!("../../src/theme.css");
        let light = css.find(":root[data-mode=\"light\"] {").unwrap();

        for (mode, part) in [(Mode::Dark, &css[..light]), (Mode::Light, &css[light..])] {
            let Color(red, green, blue, opacity) = background(mode);
            let canvas = format!("--color-canvas: #{red:02x}{green:02x}{blue:02x};");
            assert!(part.contains(&canvas), "{canvas}");
            assert_eq!(opacity, 0xff);
        }
    }
}
