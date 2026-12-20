use std::{os::windows::process::CommandExt, process::Command, ptr::null_mut};
use tao::{
    event_loop::{EventLoop, EventLoopBuilder},
    platform::windows::EventLoopBuilderExtWindows,
};
use webview2_com::{
    ClearBrowsingDataCompletedHandler, Microsoft::Web::WebView2::Win32::*,
    ProcessFailedEventHandler, TrySuspendCompletedHandler,
};
use windows_core::Interface;
use windows_sys::{
    Win32::{
        Foundation::*,
        System::Threading::CreateMutexW,
        UI::{Input::KeyboardAndMouse::*, WindowsAndMessaging::*},
    },
    w,
};
use wry::{WebView, WebViewExtWindows};

pub fn mark(hwnd: isize) {
    unsafe {
        SetPropW(hwnd as HWND, w!("QurelChatWindow"), 1_usize as HANDLE);
    }
}
unsafe extern "system" fn locate(hwnd: HWND, data: LPARAM) -> i32 {
    unsafe {
        if !GetPropW(hwnd, w!("QurelChatWindow")).is_null() {
            *(data as *mut HWND) = hwnd;
            return 0;
        }
    }
    1
}

pub fn existing(temporary: bool) -> bool {
    // A session-local mutex protects simultaneous launches until the window is ready.
    unsafe {
        let handle = CreateMutexW(null_mut(), 0, w!("Local\\qurel666.ChatGPT.v1"));
        if handle.is_null() || GetLastError() != ERROR_ALREADY_EXISTS {
            return false;
        }
        CloseHandle(handle);
        for _ in 0..100 {
            let mut hwnd: HWND = null_mut();
            EnumWindows(Some(locate), (&mut hwnd as *mut HWND) as LPARAM);
            if !hwnd.is_null() {
                if IsIconic(hwnd) != 0 {
                    ShowWindowAsync(hwnd, SW_RESTORE);
                }
                SetForegroundWindow(hwnd);
                if temporary {
                    PostMessageW(hwnd, WM_APP + 73, 0, 0);
                }
                return true;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        true
    }
}

pub fn event_loop() -> EventLoop<String> {
    let mut builder = EventLoopBuilder::<String>::with_user_event();
    let proxy =
        std::rc::Rc::new(std::cell::OnceCell::<tao::event_loop::EventLoopProxy<String>>::new());
    let sender = proxy.clone();
    builder.with_msg_hook(move |message| {
        let msg = unsafe { &*message.cast::<MSG>() };
        let action = match msg.message {
            WM_HOTKEY if msg.wParam == 731 => "toggle",
            n if n == WM_APP + 73 => "temporary",
            _ => return false,
        };
        if let Some(p) = sender.get() {
            let _ = p.send_event(action.into());
        }
        true
    });
    let events = builder.build();
    let _ = proxy.set(events.create_proxy());
    events
}

pub fn shortcut(hwnd: isize, key: &str) -> bool {
    let (mods, code) = match key {
        "Alt+Space" => (MOD_ALT, 32),
        "Ctrl+Shift+Space" => (MOD_CONTROL | MOD_SHIFT, 32),
        "Alt+G" => (MOD_ALT, 71),
        "Ctrl+Alt+G" => (MOD_CONTROL | MOD_ALT, 71),
        "off" => (0, 0),
        _ => return false,
    };
    unsafe {
        UnregisterHotKey(hwnd as HWND, 731);
        code == 0 || RegisterHotKey(hwnd as HWND, 731, mods | MOD_NOREPEAT, code) != 0
    }
}

pub fn watch(view: &WebView, proxy: tao::event_loop::EventLoopProxy<String>) {
    let mut token = 0;
    unsafe {
        let _ = view.webview().add_ProcessFailed(
            &ProcessFailedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
                    args.ProcessFailedKind(&mut kind)?;
                    if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED {
                        let _ = proxy.send_event("recover".into());
                    }
                }
                Ok(())
            })),
            &mut token,
        );
    }
}

pub fn cache(view: &WebView) -> windows_core::Result<()> {
    unsafe {
        let profile = view
            .webview()
            .cast::<ICoreWebView2_13>()?
            .Profile()?
            .cast::<ICoreWebView2Profile2>()?;
        profile.ClearBrowsingData(
            COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE,
            &ClearBrowsingDataCompletedHandler::create(Box::new(|status| {
                let text = if status.is_ok() {
                    w!("Кеш очищен")
                } else {
                    w!("Ошибка очистки кеша")
                };
                MessageBoxW(null_mut(), text, w!("ChatGPT"), MB_OK);
                Ok(())
            })),
        )
    }
}

pub fn power(view: &WebView, sleep: bool) {
    if let Ok(engine) = view.webview().cast::<ICoreWebView2_3>() {
        unsafe {
            if sleep {
                let _ = view.set_visible(false);
                let _ =
                    engine.TrySuspend(&TrySuspendCompletedHandler::create(Box::new(|_, _| Ok(()))));
            } else {
                let _ = engine.Resume();
                let _ = view.set_visible(true);
            }
        }
    }
}

pub fn notify(hwnd: isize) {
    let info = FLASHWINFO {
        cbSize: std::mem::size_of::<FLASHWINFO>() as u32,
        hwnd: hwnd as HWND,
        dwFlags: FLASHW_TRAY,
        uCount: 4,
        dwTimeout: 0,
    };
    unsafe {
        FlashWindowEx(&info);
        windows_sys::Win32::System::Diagnostics::Debug::MessageBeep(MB_ICONINFORMATION);
    }
}

pub fn update(action: &str) {
    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let Ok(root) = std::env::var("SystemRoot") else {
        return;
    };
    let _ = Command::new(
        std::path::Path::new(&root).join(r"System32\WindowsPowerShell\v1.0\powershell.exe"),
    )
    .creation_flags(0x08000000)
    .args([
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        include_str!("update.ps1"),
    ])
    .env("CHAT_EXE", exe)
    .env("CHAT_PID", std::process::id().to_string())
    .env("CHAT_VERSION", env!("CARGO_PKG_VERSION"))
    .env("CHAT_ACTION", action)
    .spawn();
}
