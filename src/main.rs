#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

use std::env;
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

const CHAT: &str = "--app=https://chatgpt.com/";
const TEMPORARY_CHAT: &str = "--app=https://chatgpt.com/?temporary-chat=true";

fn main() {
    if let Err(error) = run() {
        show_error(&error.to_string());
        std::process::exit(1);
    }
}

fn run() -> io::Result<()> {
    let mode = match env::args_os().skip(1).collect::<Vec<_>>().as_slice() {
        [] => CHAT,
        [flag] if flag == "--temporary" => TEMPORARY_CHAT,
        [flag] if flag == "--help" || flag == "-h" => {
            show_help();
            return Ok(());
        }
        _ => {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "Usage: chatgpt-portable [--temporary | --help]",
            ));
        }
    };

    if let Some(browser) = env::var_os("CHATGPT_BROWSER").filter(|value| !value.is_empty()) {
        let browser = PathBuf::from(browser);
        if !browser.is_absolute() {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "CHATGPT_BROWSER must contain the full path to a browser executable.",
            ));
        }
        return start_browser(&browser, mode).map_err(|error| {
            io::Error::new(
                error.kind(),
                format!("Could not open {}: {error}", browser.display()),
            )
        });
    }

    let mut last_error = None;
    for browser in browser_paths() {
        match start_browser(&browser, mode) {
            Ok(()) => return Ok(()),
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => last_error = Some(error),
        }
    }

    Err(last_error.unwrap_or_else(|| {
        io::Error::new(
            io::ErrorKind::NotFound,
            "No compatible browser found. Install Chrome, Brave, Vivaldi, or Edge. For a custom installation, set CHATGPT_BROWSER to the full path of the executable.",
        )
    }))
}

fn start_browser(browser: &Path, mode: &str) -> io::Result<()> {
    let mut command = Command::new(browser);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command.arg(mode).spawn()?;
    Ok(())
}

#[cfg(target_os = "windows")]
fn browser_paths() -> Vec<PathBuf> {
    let roots: Vec<_> = [
        "ProgramW6432",
        "ProgramFiles",
        "ProgramFiles(x86)",
        "LOCALAPPDATA",
    ]
    .into_iter()
    .filter_map(env::var_os)
    .map(PathBuf::from)
    .filter(|path| path.is_absolute())
    .collect();

    [
        r"Google\Chrome\Application\chrome.exe",
        r"BraveSoftware\Brave-Browser\Application\brave.exe",
        r"Vivaldi\Application\vivaldi.exe",
        r"Microsoft\Edge\Application\msedge.exe",
        r"Chromium\Application\chrome.exe",
    ]
    .iter()
    .flat_map(|browser| roots.iter().map(move |root| root.join(browser)))
    .collect()
}

#[cfg(not(target_os = "windows"))]
fn browser_paths() -> Vec<PathBuf> {
    [
        "google-chrome",
        "google-chrome-stable",
        "brave-browser",
        "vivaldi",
        "microsoft-edge",
        "chromium",
        "chromium-browser",
    ]
    .into_iter()
    .map(PathBuf::from)
    .collect()
}

fn show_error(message: &str) {
    show_message(message, 0x10);
}

fn show_help() {
    show_message(
        "Double-click to open ChatGPT. Use --temporary for Temporary Chat. Set CHATGPT_BROWSER to the full path of your preferred browser.",
        0x40,
    );
}

#[cfg(target_os = "windows")]
fn show_message(message: &str, kind: u32) {
    #[link(name = "user32")]
    unsafe extern "system" {
        fn MessageBoxW(
            window: *mut core::ffi::c_void,
            text: *const u16,
            caption: *const u16,
            kind: u32,
        ) -> i32;
    }

    let message: Vec<u16> = message.encode_utf16().chain([0]).collect();
    let title: Vec<u16> = "ChatGPT Portable".encode_utf16().chain([0]).collect();
    // Both strings are NUL-terminated and valid until MessageBoxW returns.
    unsafe {
        MessageBoxW(
            core::ptr::null_mut(),
            message.as_ptr(),
            title.as_ptr(),
            kind,
        )
    };
}

#[cfg(not(target_os = "windows"))]
fn show_message(message: &str, _kind: u32) {
    eprintln!("{message}");
}
