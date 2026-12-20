$ErrorActionPreference = "Stop"
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class WindowCheck {
    [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hwnd, int x, int y, int w, int h, bool repaint);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);
    public struct Rect { public int Left, Top, Right, Bottom; }
}
'@
function Start-ChatWindow {
    $app = Start-Process -FilePath ./target/release/chatgpt.exe -PassThru
    for ($i = 0; $i -lt 120; $i++) {
        Start-Sleep -Milliseconds 250
        $app.Refresh()
        if ($app.HasExited) { throw "Client exited during startup" }
        if ($app.MainWindowHandle -and $app.MainWindowTitle -eq "ChatGPT") { return $app }
    }
    throw "ChatGPT window did not appear. Title was $($app.MainWindowTitle)"
}
function Stop-ChatWindow($app) {
    if (!$app.CloseMainWindow() -or !$app.WaitForExit(15000)) { throw "Close failed" }
}
$app = Start-ChatWindow
if (![WindowCheck]::MoveWindow($app.MainWindowHandle, 20, 20, 720, 512, $true)) {
    throw "Resize failed"
}
Start-Sleep -Seconds 1
Stop-ChatWindow $app
$app = Start-ChatWindow
$rect = [WindowCheck+Rect]::new()
if (![WindowCheck]::GetWindowRect($app.MainWindowHandle, [ref]$rect)) { throw "Read failed" }
$width = $rect.Right - $rect.Left
$height = $rect.Bottom - $rect.Top
Write-Output "Restored window $width x $height"
Stop-ChatWindow $app
if ([Math]::Abs($width - 720) -gt 2 -or [Math]::Abs($height - 512) -gt 2) {
    throw "Window size was not restored"
}
