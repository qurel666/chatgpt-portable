#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

#[cfg(target_os = "windows")]
mod desktop;
#[cfg(target_os = "windows")]
fn main() {
    windows_app::run();
}

#[cfg(not(target_os = "windows"))]
fn main() {
    eprintln!("ChatGPT requires Windows and the Microsoft WebView2 Runtime.");
    std::process::exit(1);
}

#[cfg(target_os = "windows")]
mod windows_app {
    use std::{env, error::Error, ffi::OsString, path::PathBuf};

    use tao::{
        dpi::LogicalSize,
        event::{Event, WindowEvent},
        event_loop::ControlFlow,
        platform::windows::{IconExtWindows, WindowBuilderExtWindows, WindowExtWindows},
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

    use crate::desktop;
    const TITLE: &str = "ChatGPT";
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
                message("Usage: chatgpt [--temporary | --help]", MB_ICONERROR);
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

    fn read_size(path: &std::path::Path) -> Option<(LogicalSize<u32>, bool)> {
        let saved = std::fs::read_to_string(path).ok()?;
        let mut fields = saved.split_whitespace();
        let width = fields.next()?.parse::<u32>().ok()?;
        let height = fields.next()?.parse::<u32>().ok()?;
        let maximized = fields.next()?.parse().ok()?;
        if width < 450 || height < 360 || fields.next().is_some() {
            return None;
        }
        Some((LogicalSize::new(width, height), maximized))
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

        if desktop::existing(url == TEMPORARY_CHAT) {
            return Ok(());
        }
        let event_loop = desktop::event_loop();
        let state_file = data_directory.with_file_name("window.txt");
        let (mut normal, mut maximized) =
            read_size(&state_file).unwrap_or((LogicalSize::new(1120, 770), false));
        if let Some(monitor) = event_loop.primary_monitor() {
            let screen = monitor.size().to_logical::<u32>(monitor.scale_factor());
            normal.width = normal.width.min(screen.width.saturating_sub(16).max(450));
            normal.height = normal.height.min(screen.height.saturating_sub(80).max(360));
        }
        let icon = Icon::from_resource(1, None)?;
        let window = WindowBuilder::new()
            .with_title(TITLE)
            .with_inner_size(normal)
            .with_min_inner_size(LogicalSize::new(450, 360))
            .with_window_icon(Some(icon.clone()))
            .with_taskbar_icon(Some(icon))
            .with_visible(false)
            .build(&event_loop)?;

        desktop::mark(window.hwnd());
        let proxy = event_loop.create_proxy();
        let auto_file = data_directory.with_file_name("updates.off");
        if !auto_file.exists() {
            desktop::update("check");
        }
        let mut context = WebContext::new(Some(data_directory));
        let mut webview = Some(
            WebViewBuilder::new_with_web_context(&mut context)
                .with_url(url)
                .with_initialization_script(concat!("(()=>{if(location.origin!=='https://chatgpt.com'||top!==self)return; const css=String.raw`",include_str!("../ui/style.css"),"`;",include_str!("../ui/icons.js"),include_str!("../ui/catalog.js"),include_str!("../ui/client.js"),"})()"))
                .with_ipc_handler(move |request|{
                    if request.uri().scheme_str()==Some("https") && request.uri().host()==Some("chatgpt.com") && request.body().len()<80{
                        let _=proxy.send_event(request.body().clone());
                    }
                })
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
        if let Some(view) = webview.as_ref() {
            desktop::watch(view, event_loop.create_proxy());
        }
        window.set_visible(true);
        if maximized {
            window.set_maximized(true);
        }

        let mut minimized = false;
        event_loop.run(move |event, _, control_flow| {
            *control_flow = ControlFlow::Wait;
            if let Event::UserEvent(ref action) = event
                && let Some(view) = webview.as_ref()
            {
                match action.as_str() {
                    "toggle" => {
                        if window.is_focused() {
                            window.set_minimized(true)
                        } else {
                            window.set_minimized(false);
                            window.set_focus();
                        }
                    }
                    "temporary" => {
                        let _ = view.load_url(TEMPORARY_CHAT);
                    }
                    "pin" => window.set_always_on_top(true),
                    "unpin" => window.set_always_on_top(false),
                    "sleep" if window.is_minimized() => desktop::power(view, true),
                    "notify" if !window.is_focused() => desktop::notify(window.hwnd()),
                    "cache" => {
                        if desktop::cache(view).is_err() {
                            message("WebView2 cache unavailable", MB_ICONERROR);
                        }
                    }
                    "recover" => {
                        let _ = view.reload();
                    }
                    "updates:on" => {
                        let _ = std::fs::remove_file(&auto_file);
                        desktop::update("check");
                    }
                    "updates:off" => {
                        let _ = std::fs::write(&auto_file, "off");
                    }
                    "updates:check" if !auto_file.exists() => desktop::update("check"),
                    "updates:manual" => desktop::update("manual"),
                    "rollback" => {
                        if unsafe {
                            windows_sys::Win32::UI::WindowsAndMessaging::MessageBoxW(
                                window.hwnd() as _,
                                w!("Вернуть предыдущую версию при выходе?"),
                                w!("ChatGPT"),
                                4,
                            )
                        } == 6
                        {
                            desktop::update("rollback");
                        }
                    }
                    _ => {
                        if let Some(key) = action.strip_prefix("key:")
                            && !desktop::shortcut(window.hwnd(), key)
                        {
                            let _ = view.evaluate_script(
                                "window.dispatchEvent(new Event('chat-key-error'))",
                            );
                        }
                        if let Some(scale) = action
                            .strip_prefix("zoom:")
                            .and_then(|v| v.parse::<u32>().ok())
                        {
                            let _ = view.zoom(scale.clamp(60, 180) as f64 / 100.0);
                        }
                    }
                }
                return;
            }
            let Event::WindowEvent {
                event, window_id, ..
            } = event
            else {
                return;
            };
            if window_id != window.id() {
                return;
            }
            if (window.is_minimized() != minimized || matches!(event, WindowEvent::Focused(true)))
                && let Some(view) = webview.as_ref()
            {
                minimized = window.is_minimized();
                if !minimized {
                    desktop::power(view, false);
                }
                let _ = view.evaluate_script(&format!(
                    "window.dispatchEvent(new CustomEvent('chat-window',{{detail:{minimized}}}))"
                ));
            }
            if matches!(event, WindowEvent::Resized(_) | WindowEvent::CloseRequested)
                && !window.is_minimized()
            {
                maximized = window.is_maximized();
                if !maximized {
                    let size = window.inner_size().to_logical::<u32>(window.scale_factor());
                    if size.width >= 450 && size.height >= 360 {
                        normal = size;
                    }
                }
            }
            if matches!(event, WindowEvent::CloseRequested) {
                let contents = format!("{} {} {maximized}", normal.width, normal.height);
                let temp = state_file.with_extension(format!("{}.tmp", std::process::id()));
                if std::fs::write(&temp, contents)
                    .and_then(|_| std::fs::rename(&temp, &state_file))
                    .is_err()
                {
                    let _ = std::fs::remove_file(temp);
                    message("Could not save the window size.", MB_ICONERROR);
                }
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
                w!("ChatGPT"),
                MB_OK | icon,
            );
        }
    }
}
