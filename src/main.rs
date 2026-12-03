#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

#[cfg(target_os = "windows")]
fn main() {
    windows_app::run();
}

#[cfg(not(target_os = "windows"))]
fn main() {
    eprintln!("ChatGPT Portable requires Windows and the Microsoft WebView2 Runtime.");
    std::process::exit(1);
}

#[cfg(target_os = "windows")]
mod windows_app {
    use std::{env, error::Error, ffi::OsString, path::PathBuf};

    use tao::{
        dpi::LogicalSize,
        event::{Event, WindowEvent},
        event_loop::{ControlFlow, EventLoop},
        platform::windows::{IconExtWindows, WindowBuilderExtWindows},
        window::{Icon, WindowBuilder},
    };
    use windows_sys::{
        Win32::UI::{
            Shell::SetCurrentProcessExplicitAppUserModelID,
            WindowsAndMessaging::{MB_ICONERROR, MB_ICONINFORMATION, MB_OK, MessageBoxW},
        },
        w,
    };
    use wry::{NewWindowResponse, WebContext, WebViewBuilder, WebViewBuilderExtWindows};

    const TITLE: &str = "ChatGPT Portable";
    const CHAT: &str = "https://chatgpt.com/";
    const TEMPORARY_CHAT: &str = "https://chatgpt.com/?temporary-chat=true";

    pub fn run() {
        let args: Vec<OsString> = env::args_os().skip(1).collect();
        let url = match args.as_slice() {
            [] => CHAT,
            [flag] if flag == "--temporary" => TEMPORARY_CHAT,
            [flag] if flag == "--help" || flag == "-h" => {
                message(
                    "Double-click to open ChatGPT. Use --temporary for Temporary Chat.",
                    MB_ICONINFORMATION,
                );
                return;
            }
            _ => {
                message(
                    "Usage: chatgpt-portable [--temporary | --help]",
                    MB_ICONERROR,
                );
                std::process::exit(2);
            }
        };

        if wry::webview_version().is_err() {
            message(
                "Microsoft Edge WebView2 Runtime is required. Get it at https://developer.microsoft.com/microsoft-edge/webview2/",
                MB_ICONERROR,
            );
            std::process::exit(1);
        }

        if let Err(error) = open_window(url) {
            message(&format!("Could not open ChatGPT: {error}"), MB_ICONERROR);
            std::process::exit(1);
        }
    }

    fn open_window(url: &str) -> Result<(), Box<dyn Error>> {
        let data_directory =
            PathBuf::from(env::var_os("LOCALAPPDATA").ok_or("LOCALAPPDATA is unavailable")?)
                .join("ChatGPT Portable")
                .join("WebView2");
        std::fs::create_dir_all(&data_directory)?;

        // Set the shell identity before creating any top-level windows.
        let status =
            unsafe { SetCurrentProcessExplicitAppUserModelID(w!("qurel666.ChatGPTPortable")) };
        if status < 0 {
            return Err(
                format!("Could not set the Windows app identity (HRESULT {status:#x})").into(),
            );
        }

        let event_loop = EventLoop::new();
        let icon = Icon::from_resource(1, None)?;
        let window = WindowBuilder::new()
            .with_title(TITLE)
            .with_inner_size(LogicalSize::new(1120, 770))
            .with_min_inner_size(LogicalSize::new(450, 360))
            .with_window_icon(Some(icon.clone()))
            .with_taskbar_icon(Some(icon))
            .with_visible(false)
            .build(&event_loop)?;

        let mut context = WebContext::new(Some(data_directory));
        let mut webview = Some(
            WebViewBuilder::new_with_web_context(&mut context)
                .with_url(url)
                .with_additional_browser_args("")
                .with_navigation_handler(|url| {
                    browser_url(&url) || url.starts_with("blob:https://")
                })
                .with_new_window_req_handler(|url, _| {
                    if browser_url(&url) {
                        // WebView2 owns these popups, including account sign-in windows.
                        NewWindowResponse::Allow
                    } else {
                        NewWindowResponse::Deny
                    }
                })
                .build(&window)?,
        );
        window.set_visible(true);

        event_loop.run(move |event, _, control_flow| {
            *control_flow = ControlFlow::Wait;
            if let Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                window_id,
                ..
            } = event
                && window_id == window.id()
            {
                // Close the WebView controller while its native parent still exists.
                drop(webview.take());
                *control_flow = ControlFlow::Exit;
            }
        });
    }

    fn browser_url(url: &str) -> bool {
        url.starts_with("https://") || url == "about:blank"
    }

    fn message(text: &str, icon: u32) {
        let text: Vec<u16> = text.encode_utf16().chain([0]).collect();
        // The strings are NUL-terminated and valid until the call returns.
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                w!("ChatGPT Portable"),
                MB_OK | icon,
            );
        }
    }
}
