# Ảnh cặp đôi component React và GPUI (U10). Chỉ dừng process do script mở (theo id).
param([switch]$SkipReact, [switch]$SkipGpui)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$repo = Split-Path -Parent (Split-Path -Parent $root)
$frontend = Join-Path $repo 'frontend'
$tmp = Join-Path $frontend 'gallery-tmp'
$pairs = Join-Path $root 'report-images\components'
$sizes = Join-Path $root 'out\gallery'
$exe = Join-Path $root 'target\x86_64-pc-windows-msvc\release\erd-gpui-gallery.exe'
New-Item -ItemType Directory -Force $pairs, $sizes | Out-Null

Add-Type -AssemblyName System.Drawing
Add-Type -Name Gallery -Namespace Erd -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern uint GetDpiForSystem();
[DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window, out RECT rect);
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window, IntPtr hdc, uint flags);
'@
$null = [Erd.Gallery]::SetProcessDPIAware()
$scale = [Erd.Gallery]::GetDpiForSystem() / 96

function Save-Shot($window, [string]$path) {
    $rect = New-Object Erd.Gallery+RECT
    if (-not [Erd.Gallery]::GetClientRect($window, [ref]$rect) -or $rect.Right -le 0) { throw 'cửa sổ không có vùng vẽ' }
    $bitmap = [System.Drawing.Bitmap]::new($rect.Right, $rect.Bottom)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $hdc = $graphics.GetHdc()
    # PW_CLIENTONLY | PW_RENDERFULLCONTENT: lấy được nội dung của swap chain DirectX.
    $ok = [Erd.Gallery]::PrintWindow($window, $hdc, 3)
    $graphics.ReleaseHdc($hdc)
    $graphics.Dispose()
    if (-not $ok) { throw 'không chụp được cửa sổ' }
    $bitmap.Save($path)
    $bitmap.Dispose()
}

if (-not $SkipReact) {
    if (Test-Path $tmp) { throw "BLOCKED: $tmp đã có, script không xoá thư mục không do nó tạo." }
    $vite = $null
    try {
        New-Item -ItemType Directory $tmp | Out-Null
        Copy-Item (Join-Path $PSScriptRoot 'react-gallery\*'), (Join-Path $root 'gallery-data.json') $tmp
        if (Get-NetTCPConnection -LocalPort 5199 -State Listen -ErrorAction SilentlyContinue) { throw 'BLOCKED: cổng 5199 đang bận.' }
        $vite = Start-Process node -ArgumentList 'node_modules/vite/bin/vite.js', '--port', '5199', '--strictPort' `
            -WorkingDirectory $frontend -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput (Join-Path $sizes 'vite.out') -RedirectStandardError (Join-Path $sizes 'vite.err')
        $url = 'http://127.0.0.1:5199/gallery-tmp/index.html'
        for ($i = 0; ; $i++) {
            try { $null = Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 5; break }
            catch { if ($i -ge 60 -or $vite.HasExited) { throw 'không nạp được trang React' }; Start-Sleep -Seconds 1 }
        }
        & node (Join-Path $tmp 'shot.mjs') --url $url --out $pairs --scale $scale
        if ($LASTEXITCODE -ne 0) { throw 'shot.mjs lỗi' }
    } finally {
        if ($vite -and -not $vite.HasExited) { taskkill /PID $vite.Id /T /F | Out-Null }
        Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
}

if ($SkipGpui) { return }
if (-not (Test-Path $exe)) { throw 'Chưa build erd-gpui-gallery.exe (bản release).' }
$shots = @('buttons', 'display', 'inputs', 'combobox', 'modals', 'tabs', 'data_grid', 'mongo' | ForEach-Object { @{ name = $_; args = "--section $_" } })
$shots += 'combobox', 'confirm', 'date_time', 'export_profile', 'import_password', 'toast', 'grid_menu' |
    ForEach-Object { @{ name = "open_$_"; args = "--open $_" } }
foreach ($size in 'small', 'medium', 'large') {
    foreach ($theme in 'light', 'dark') {
        foreach ($shot in $shots) {
            $app = Start-Process $exe -PassThru -ArgumentList "$($shot.args) --theme $theme --size $size"
            try {
                for ($i = 0; $app.MainWindowHandle -eq 0; $i++) {
                    if ($i -ge 100 -or $app.HasExited) { throw "không mở được cửa sổ: $($shot.name)" }
                    Start-Sleep -Milliseconds 100
                    $app.Refresh()
                }
                # Chờ hiệu ứng mở lớp nổi xong.
                Start-Sleep -Milliseconds 1500
                $path = if ($size -eq 'medium') { Join-Path $pairs "$($shot.name)-$theme-gpui.png" }
                        else { Join-Path $sizes "$($shot.name)-$theme-$size.png" }
                Save-Shot $app.MainWindowHandle $path
            } finally {
                if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force; $app.WaitForExit() }
            }
        }
    }
}
"gpui: $($shots.Count * 6) ảnh, scale $scale"
