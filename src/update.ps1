$ErrorActionPreference = 'Stop'
$exe = $env:CHAT_EXE
$backup = $exe + '.previous'
$action = $env:CHAT_ACTION
$profilePath = Join-Path $env:LOCALAPPDATA 'ChatGPT Portable'
$disabled = Join-Path $profilePath 'updates.off'
$mutex = New-Object System.Threading.Mutex($false, ('Local\QurelUpdate' + $env:CHAT_PID))
function Show-UpdateMessage($text) {
    if ($action -ne 'check') {
        Add-Type -AssemblyName System.Windows.Forms
        [void][System.Windows.Forms.MessageBox]::Show($text, 'ChatGPT')
    }
}
if ($action -eq 'rollback') {
    if (!(Test-Path -LiteralPath $backup)) { Show-UpdateMessage 'No previous build available.'; return }
    Set-Content -LiteralPath $disabled -Value 'off'
    Wait-Process -Id $env:CHAT_PID -ErrorAction SilentlyContinue
    [IO.File]::Replace($backup,$exe,($exe + '.replaced'))
    return
}
if (!$mutex.WaitOne(0)) { Show-UpdateMessage 'Update already running.'; return }
$folder = Join-Path (Split-Path $exe) ([guid]::NewGuid().ToString())
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/qurel666/chatgpt-portable/releases/latest' -TimeoutSec 25
    if ($release.tag_name -notmatch '^v[0-9]+\.[0-9]+\.[0-9]+$') { throw 'Unexpected tag' }
    if ([version]$release.tag_name.Substring(1) -le [version]$env:CHAT_VERSION) {
        Show-UpdateMessage 'Your version is up to date.'
        return
    }
    $asset = $release.assets | Where-Object name -eq 'chatgpt-windows-x64.zip'
    $url = 'https://github.com/qurel666/chatgpt-portable/releases/download/' + $release.tag_name + '/chatgpt-windows-x64.zip'
    if ($asset.browser_download_url -cne $url -or $asset.digest -notmatch '^sha256:[a-f0-9]{64}$') { throw 'Missing release digest' }
    [void][IO.Directory]::CreateDirectory($folder)
    $zip = Join-Path $folder 'update.zip'
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip -TimeoutSec 120
    if (('sha256:' + (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash) -ne $asset.digest) { throw 'Invalid archive' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($zip)
    $new = Join-Path $folder 'chatgpt.exe'
    try {
        [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry('chatgpt.exe'),$new)
    } finally { $archive.Dispose() }
    Show-UpdateMessage 'Update ready. Close ChatGPT to install.'
    Wait-Process -Id $env:CHAT_PID -ErrorAction SilentlyContinue
    if ($action -eq 'manual' -or !(Test-Path -LiteralPath $disabled)) {
        [IO.File]::Replace($new,$exe,$backup)
    }
} catch { Show-UpdateMessage $_.Exception.Message }
finally {
    if (Test-Path -LiteralPath $folder) { Remove-Item -LiteralPath $folder -Recurse -Force }
    $mutex.ReleaseMutex()
}
