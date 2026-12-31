# Ảnh cặp đôi component React và GPUI (U10). Chỉ dừng process do script mở (theo id).
param(
    [switch]$SkipReact, [switch]$SkipGpui, [switch]$TabDrag, [switch]$MongoRow,
    # Đo RAM (Private Working Set) và CPU lúc đứng yên của từng mục.
    [switch]$Ram, [string]$Label, [ValidateSet('off', 'sample')][string]$Glass = 'off',
    [int]$Runs = 3, [string[]]$Sections,
    # Chạy exe mốc `out/glass/<tên>.exe` thay cho bản build release.
    [ValidateSet('before', 'u24', 'u25', 'u26', 'u27')][string]$Exe,
    # Đo với chuyển động chạy (không truyền `--still`), chỉ đi với `-Ram`.
    [switch]$Motion
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$root = Split-Path -Parent $PSScriptRoot
$repo = Split-Path -Parent (Split-Path -Parent $root)
$frontend = Join-Path $repo 'frontend'
$tmp = Join-Path $frontend 'gallery-tmp'
$pairs = Join-Path $root 'report-images\components'
$sizes = Join-Path $root 'out\gallery'
# `$Exe` và `$exe` là một biến trong PowerShell, nên đường dẫn đặt tên khác.
$gallery = Join-Path $root 'target\x86_64-pc-windows-msvc\release\erd-gpui-gallery.exe'
if ($Motion -and -not $Ram) { throw '-Motion chỉ đi với -Ram' }
if ($Ram -and -not $Label) { throw '-Ram cần -Label' }
if ($Exe) {
    if (-not ($Ram -or $TabDrag -or $MongoRow)) { throw '-Exe chỉ đi với -Ram, -TabDrag hay -MongoRow' }
    $gallery = Join-Path $root "out\glass\$Exe.exe"
    if (-not (Test-Path $gallery)) { throw "không có $gallery" }
}
# Hai bản mốc cũ không biết cờ `--still`.
$still = if ($Motion -or $Exe -in 'before', 'u24') { '' } else { ' --still' }
New-Item -ItemType Directory -Force $pairs, $sizes | Out-Null

Add-Type -AssemblyName System.Drawing
Add-Type -Name Gallery -Namespace Erd -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern uint GetDpiForSystem();
[DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window, out RECT rect);
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window, IntPtr hdc, uint flags);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr wparam, IntPtr lparam);
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);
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

if (-not $Ram -and -not $TabDrag -and -not $MongoRow -and -not $SkipReact -and $Glass -eq 'off') {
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

# Mở gallery, chạy $action trên cửa sổ rồi tắt đúng process đó.
function Use-Gallery([string]$arguments, [scriptblock]$action) {
    $app = Start-Process $gallery -PassThru -ArgumentList "$arguments$still"
    try {
        for ($i = 0; $app.MainWindowHandle -eq 0; $i++) {
            if ($i -ge 100 -or $app.HasExited) { throw "không mở được cửa sổ: $arguments" }
            Start-Sleep -Milliseconds 100
            $app.Refresh()
        }
        # Chờ hiệu ứng mở lớp nổi xong.
        Start-Sleep -Milliseconds 1500
        & $action $app.MainWindowHandle
    } finally {
        if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force; $app.WaitForExit() }
    }
}

function Read-Pixels([string]$path) {
    $bitmap = [System.Drawing.Bitmap]::new($path)
    $area = [System.Drawing.Rectangle]::new(0, 0, $bitmap.Width, $bitmap.Height)
    $data = $bitmap.LockBits($area, 'ReadOnly', 'Format32bppArgb')
    $bytes = [byte[]]::new($data.Stride * $data.Height)
    [Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
    $bitmap.UnlockBits($data)
    $image = @{ bytes = $bytes; stride = $data.Stride; width = $data.Width; height = $data.Height }
    $bitmap.Dispose()
    $image
}

# Hai điểm ảnh khác nhau khi một kênh lệch quá 2.
function Test-Differs($a, [int]$i, $b, [int]$j) {
    foreach ($channel in 0, 1, 2) {
        if ([math]::Abs($a.bytes[$i + $channel] - $b.bytes[$j + $channel]) -gt 2) { return $true }
    }
    $false
}

# Số điểm ảnh khác giữa hai ảnh trong vùng logic $box = x0, y0, x1, y1 (không tính x1, y1).
function Measure-Diff($a, $b, [double[]]$box) {
    $x0, $y0, $x1, $y1 = $box
    $count = 0
    for ($y = [int][math]::Floor($y0 * $scale); $y -lt [math]::Ceiling($y1 * $scale); $y++) {
        for ($x = [int][math]::Floor($x0 * $scale); $x -lt [math]::Ceiling($x1 * $scale); $x++) {
            $i = $y * $a.stride + $x * 4
            if (Test-Differs $a $i $b $i) { $count++ }
        }
    }
    $count
}

# Kích thước logic theo cỡ, tính từ `Metrics` và bố cục mục `tabs`; `strip` là góc trên trái tab đầu của dải 1, 2.
$tabSizes = [ordered]@{
    small  = @{ foot = 15; width = 175; height = 30; gap = 4; padding = 7; close = 19.25; strip = @((90, 89), (14, 250)) }
    medium = @{ foot = 16; width = 200; height = 34; gap = 4; padding = 8; close = 22; strip = @((103, 102), (16, 287)) }
    large  = @{ foot = 18; width = 225; height = 38; gap = 5; padding = 9; close = 24.75; strip = @((123, 116), (18, 326)) }
}

# Chuột giả bằng PostMessage, không di chuyển con trỏ thật.
function Send-Mouse($window, [uint32]$message, [int]$wparam, [double]$x, [double]$y) {
    $lparam = ([int][math]::Round($y * $scale) -shl 16) -bor ([int][math]::Round($x * $scale) -band 0xFFFF)
    if (-not [Erd.Gallery]::PostMessage($window, $message, [IntPtr]$wparam, [IntPtr]$lparam)) { throw 'PostMessage lỗi' }
}

# Mép trái tab đầu phải đúng chỗ ghi trong `$tabSizes`, nếu không mọi vùng đo đều sai.
function Assert-TabAt($image, $left, $middle) {
    $row = [int][math]::Round($middle * $scale) * $image.stride
    $x = [int][math]::Floor($left * $scale)
    $inside = $row + ($x + [int](4 * $scale)) * 4
    if (-not (($x - 1)..($x + 1) | Where-Object { Test-Differs $image ($row + $_ * 4) $image $inside })) {
        throw "không thấy mép trái tab ở x=$left, y=$middle"
    }
}

# Kéo tab đầu của một dải: rest (chưa bấm), held (đang kéo, về chỗ cũ), moved (dải 1, dịch 6 px).
function Save-TabDrag([int]$strip, [string]$theme, [string]$size, [string]$folder) {
    $m = $tabSizes[$size]
    $left, $top = $m.strip[$strip - 1]
    $x = $left + 24
    $y = $top + $m.height / 2
    Use-Gallery "--section tabs --theme $theme --size $size" {
        param($window)
        $shot = { param($state) Save-Shot $window (Join-Path $folder "$strip-$state-$theme-$size.png") }
        & $shot 'rest'
        Send-Mouse $window 0x200 0 $x $y
        Start-Sleep -Milliseconds 100
        Send-Mouse $window 0x201 1 $x $y
        # Listener kéo chỉ có sau khung hình kế tiếp; gửi dồn thì sự kiện bị mất.
        Start-Sleep -Milliseconds 100
        Send-Mouse $window 0x200 1 ($x + 8) $y
        Start-Sleep -Milliseconds 100
        Send-Mouse $window 0x200 1 $x $y
        Start-Sleep -Milliseconds 600
        & $shot 'held'
        if ($strip -eq 1) {
            Send-Mouse $window 0x200 1 ($x + 6) $y
            Start-Sleep -Milliseconds 600
            & $shot 'moved'
        }
    }
}

# So ảnh `held` với `rest`: vùng chân cong trái và hộp nút đóng của tab đầu.
function Measure-TabDrag([int]$strip, [string]$theme, [string]$size, [string]$folder) {
    $m = $tabSizes[$size]
    $left, $top = $m.strip[$strip - 1]
    $rest = Read-Pixels (Join-Path $folder "$strip-rest-$theme-$size.png")
    $held = Read-Pixels (Join-Path $folder "$strip-held-$theme-$size.png")
    Assert-TabAt $rest $left ($top + $m.height / 2)
    $frame = $top + $m.height + $m.gap
    $foot = Measure-Diff $rest $held @(($left - $m.foot), ($frame - $m.foot + 1), ($left + 2), ($frame + 1))
    $right = $left + $m.width - 1 - $m.padding
    $above = $top + ($m.height - $m.close) / 2
    $close = Measure-Diff $rest $held @(($right - $m.close), $above, $right, ($above + $m.close))
    # Hình đang kéo không có nút đóng.
    if ($close -eq 0) { throw "không vào được trạng thái kéo: $strip-$theme-$size" }
    '| {0}-held-{1}-{2} | {3} | {0} | {4} | {5} |' -f $strip, $theme, $size, $scale, $foot, $close
}

# Khung bao các điểm ảnh màu $rgb (BGRA) nằm trong đoạn ngang liền nhau dài ít nhất $minRun.
function Find-Box($image, [int]$rgb, [int]$minRun) {
    $bytes = $image.bytes
    $blue = $rgb -band 0xFF; $green = ($rgb -shr 8) -band 0xFF; $red = $rgb -shr 16
    $box = @{ x0 = $image.width; y0 = -1; x1 = -1; y1 = -1 }
    for ($y = 0; $y -lt $image.height; $y++) {
        $run = 0
        for ($x = 0; $x -lt $image.width; $x++) {
            $i = $y * $image.stride + $x * 4
            if ([math]::Abs($bytes[$i] - $blue) -gt 2 -or [math]::Abs($bytes[$i + 1] - $green) -gt 2 -or
                [math]::Abs($bytes[$i + 2] - $red) -gt 2) { $run = 0; continue }
            if (++$run -lt $minRun) { continue }
            if ($box.y0 -lt 0) { $box.y0 = $y }
            $box.y1 = $y
            if ($x - $run + 1 -lt $box.x0) { $box.x0 = $x - $run + 1 }
            if ($x -gt $box.x1) { $box.x1 = $x }
        }
    }
    if ($box.y0 -lt 0) { throw ('không thấy màu #{0:x6}' -f $rgb) }
    $box
}

function Test-Pixel($image, [int]$x, [int]$y, [int]$other) {
    -not (Test-Differs $image ($y * $image.stride + $x * 4) $image $other)
}

# Đường kẻ trên, dưới của dòng, dò từ cột trống $x sát trái phần tử; `left` là đầu trái đường kẻ dưới.
function Find-Lines($image, [int]$x, [int]$middle) {
    $background = $middle * $image.stride + $x * 4
    $top = $middle
    while ($top -gt 0 -and (Test-Pixel $image $x $top $background)) { $top-- }
    $bottom = $middle
    while ($bottom -lt $image.height - 1 -and (Test-Pixel $image $x $bottom $background)) { $bottom++ }
    if ($top -eq 0 -or $bottom -eq $image.height - 1) { throw "không thấy đường kẻ ở x=$x, y=$middle" }
    $line = $bottom * $image.stride + $x * 4
    $left = $x
    while ($left -gt 0 -and (Test-Pixel $image ($left - 1) $bottom $line)) { $left-- }
    @{ top = $top; bottom = $bottom; left = $left; background = $background }
}

# Số điểm ảnh nền từ mỗi đường kẻ tới viền phần tử, trên cột $x.
function Measure-Gap($image, [int]$x, $lines) {
    $above = 0
    while (Test-Pixel $image $x ($lines.top + 1 + $above) $lines.background) {
        if (++$above -ge $lines.bottom - $lines.top - 1) { throw "không thấy phần tử ở cột x=$x" }
    }
    $below = 0
    while (Test-Pixel $image $x ($lines.bottom - 1 - $below) $lines.background) { $below++ }
    $above, $below
}

# Cột giữa của từng phần tử trên dòng thêm trường, theo bề rộng và khoảng cách trong `add_form`.
function Get-AddColumns($image, [double]$rem) {
    $ok = Find-Box $image 0x1f7a33 1
    $width = $ok.x1 - $ok.x0 + 1
    if ($width -ne $ok.y1 - $ok.y0 + 1) { throw 'khung màu xanh lá không phải một nút vuông' }
    $unit = $rem * $scale
    $gap = 0.25 * $unit
    $lines = Find-Lines $image ($ok.x0 - [int](2 * $scale)) (($ok.y0 + $ok.y1) -shr 1)
    # Dòng thêm ở độ sâu 1: thụt trái (1 + 0.25) rem.
    $form = $lines.left + 1.25 * $unit
    $select = $ok.x0 - $gap - 7 * $unit
    $columns = [ordered]@{
        name  = $form + 4 * $unit
        value = ($form + 8 * $unit + $gap + $select - $gap) / 2
        type  = $select + 3.5 * $unit
        ok    = $ok.x0 + $width / 2
        x     = $ok.x1 + 1 + $gap + $width / 2
    }
    @{ lines = $lines; columns = $columns }
}

# Ô sửa tại chỗ: tìm cạnh trên, dưới qua đoạn viền dài, rồi dò sang trái tới mép ngoài.
function Get-EditColumns($image, [int]$accent) {
    $box = Find-Box $image $accent ([int](200 * $scale))
    $middle = ($box.y0 + $box.y1) -shr 1
    $row = $middle * $image.stride
    $isAccent = {
        param($x)
        $color = $image.bytes[($row + $x * 4 + 2)..($row + $x * 4)]
        -not (0..2 | Where-Object { [math]::Abs($color[$_] - (($accent -shr (16 - 8 * $_)) -band 0xFF)) -gt 2 })
    }
    $left = $box.x0
    while ($left -gt 0 -and -not (& $isAccent $left)) { $left-- }
    while ($left -gt 0 -and (& $isAccent ($left - 1))) { $left-- }
    $lines = Find-Lines $image ($left - [int](2 * $scale)) $middle
    @{ lines = $lines; columns = [ordered]@{ editor = ($box.x0 + $box.x1) / 2 } }
}

$rem = @{ small = 14; medium = 16; large = 18 }
$allSections = 'buttons', 'display', 'inputs', 'combobox', 'modals', 'tabs', 'data_grid', 'mongo'

# Độ lệch lớn nhất trong ba kênh màu giữa hai điểm ảnh.
function Get-Contrast($image, [int]$i, [int]$j) {
    (0..2 | ForEach-Object { [math]::Abs($image.bytes[$i + $_] - $image.bytes[$j + $_]) } | Measure-Object -Maximum).Maximum
}

# Bấm vào dòng `_id` (trên dòng thêm một dòng) để chọn document, dòng thêm trường có nền tô.
function Select-Document($window, [string]$path, [string]$size) {
    $image = Read-Pixels $path
    $lines = (Get-AddColumns $image $rem[$size]).lines
    $x = $image.width / 2 / $scale
    $y = ($lines.top - 1.5 * ($lines.bottom - $lines.top)) / $scale
    foreach ($step in @(0x200, 0), @(0x201, 1), @(0x202, 0)) {
        Send-Mouse $window $step[0] $step[1] $x $y
        Start-Sleep -Milliseconds 100
    }
    Start-Sleep -Milliseconds 500
}

$rowColor = @{}
function Measure-MongoRow([string]$id, [string]$theme, [string]$size, [string]$path) {
    $image = Read-Pixels $path
    $found = if ($id -eq 'mongo_edit') { Get-EditColumns $image $(if ($theme -eq 'light') { 0x0066cc } else { 0x2997ff }) }
             else { Get-AddColumns $image $rem[$size] }
    $background = $found.lines.background
    if ($id -eq 'mongo_add') { $rowColor["$theme-$size"] = @{ bytes = $image.bytes[$background..($background + 2)] } }
    if ($id -eq 'mongo_add_selected' -and -not (Test-Differs $rowColor["$theme-$size"] 0 $image $background)) {
        throw "chưa chọn được hàng: $theme-$size"
    }
    foreach ($name in $found.columns.Keys) {
        $x = [int][math]::Floor($found.columns[$name])
        $above, $below = Measure-Gap $image $x $found.lines
        $fill = $border = '-'
        if ($name -in 'name', 'value', 'type') {
            $edge = ($found.lines.top + 1 + $above) * $image.stride + $x * 4
            $border = Get-Contrast $image $edge $background
            $fill = Get-Contrast $image ($edge + [int][math]::Round(3 * $scale) * $image.stride) $background
        }
        '| {0}-{1}-{2} | {3} | {4} | {5} | {6} | {7} | {8} |' -f $id, $theme, $size, $scale, $name, $above, $below, $fill, $border
    }
}

function Read-Pws([int]$id) {
    $row = Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter "IDProcess=$id"
    if (-not $row) { throw 'không đọc được PWS: process đã thoát' }
    [math]::Round($row.WorkingSetPrivate / 1MB, 1)
}

# % của một nhân trong 10 giây.
function Read-Cpu($app) {
    $app.Refresh()
    $used = $app.TotalProcessorTime
    $clock = [System.Diagnostics.Stopwatch]::StartNew()
    Start-Sleep -Seconds 10
    $app.Refresh()
    [math]::Round(($app.TotalProcessorTime - $used).TotalSeconds / $clock.Elapsed.TotalSeconds * 100, 2)
}

# Mỗi lần một process mới, sáng, medium, đọc 15 s sau khi cửa sổ sẵn sàng.
function Measure-Ram([string[]]$sections) {
    # Bản mốc chưa có cờ `--glass`, nên `off` không truyền cờ.
    $flag = if ($Glass -eq 'off') { '' } else { " --glass $Glass" }
    $session = (Get-Process -Id $PID).SessionId
    foreach ($section in $sections) {
        foreach ($run in 1..$Runs) {
            if (Get-Process LogonUI -ErrorAction SilentlyContinue | Where-Object SessionId -eq $session) { throw 'BLOCKED: màn hình đang khoá' }
            $pws, $cpu = Use-Gallery "--section $section --theme light --size medium$flag" {
                Start-Sleep -Seconds 15
                Read-Pws $app.Id
                Read-Cpu $app
            }
            Write-Host "$section lần $run PWS $pws MB, CPU $cpu %"
            [pscustomobject]@{ label = $Label; glass = $Glass; section = $section; run = $run; pwsMb = $pws; cpuPct = $cpu }
        }
    }
}

if ($SkipGpui) { return }
if ($Ram) {
    if (-not (Test-Path $gallery)) { throw "không có $gallery" }
    # `-File` truyền `a,b` thành một chuỗi.
    $list = if ($Sections) { @($Sections -split ',') } else { $allSections }
    try {
        # ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
        $null = [Erd.Gallery]::SetThreadExecutionState([uint32]'0x80000003')
        $rows = @(Measure-Ram $list)
    } finally {
        $null = [Erd.Gallery]::SetThreadExecutionState([uint32]'0x80000000')
    }
    $suffix = if ($Motion) { '-motion' } else { '' }
    $rows | Export-Csv (Join-Path $root "out\gallery-ram-$Label-$Glass$suffix.csv") -NoTypeInformation -Encoding utf8
    "| mục | PWS trung vị (MB), $Label, kính $Glass | CPU trung vị (% một nhân) |"
    '|---|---|---|'
    foreach ($group in $rows | Group-Object section) {
        $pws, $cpu = foreach ($column in 'pwsMb', 'cpuPct') {
            $sorted = @($group.Group.$column | Sort-Object)
            $sorted[[int][math]::Floor($sorted.Count / 2)]
        }
        '| {0} | {1:0.0} | {2:0.00} |' -f $group.Name, $pws, $cpu
    }
    return
}
if (-not (Test-Path $gallery)) { throw 'Chưa build erd-gpui-gallery.exe (bản release).' }
if ($MongoRow) {
    $folder = Join-Path $root 'out\mongo-row'
    New-Item -ItemType Directory -Force $folder | Out-Null
    '| ảnh | scale | phần tử | hở trên | hở dưới | nền ô lệch hàng | viền lệch hàng |'
    '|---|---|---|---|---|---|---|'
    foreach ($id in 'mongo_add', 'mongo_edit') {
        foreach ($theme in 'light', 'dark') {
            foreach ($size in 'small', 'medium', 'large') {
                $path = Join-Path $folder "$id-$theme-$size.png"
                $selected = Join-Path $folder "mongo_add_selected-$theme-$size.png"
                Use-Gallery "--open $id --theme $theme --size $size" {
                    param($window)
                    Save-Shot $window $path
                    if ($id -eq 'mongo_add') {
                        Select-Document $window $path $size
                        Save-Shot $window $selected
                    }
                }
                Measure-MongoRow $id $theme $size $path
                if ($id -eq 'mongo_add') { Measure-MongoRow 'mongo_add_selected' $theme $size $selected }
            }
        }
    }
    return
}
if ($TabDrag) {
    $folder = Join-Path $root 'out\tab-drag'
    New-Item -ItemType Directory -Force $folder | Out-Null
    '| ảnh | scale | dải | vùng chân khác | vùng nút đóng khác |'
    '|---|---|---|---|---|'
    foreach ($strip in 1, 2) {
        foreach ($theme in 'light', 'dark') {
            foreach ($size in $tabSizes.Keys) {
                Save-TabDrag $strip $theme $size $folder
                Measure-TabDrag $strip $theme $size $folder
            }
        }
    }
    return
}
$shots = @($allSections | ForEach-Object { @{ name = $_; args = "--section $_" } })
$shots += 'combobox', 'confirm', 'date_time', 'export_profile', 'import_password', 'toast', 'grid_menu' |
    ForEach-Object { @{ name = "open_$_"; args = "--open $_" } }
# Kính bật: chỉ cỡ medium, ảnh để riêng, không đè ảnh cặp đôi.
if ($Glass -ne 'off') {
    $folder = Join-Path $root 'out\gallery-glass'
    New-Item -ItemType Directory -Force $folder | Out-Null
    foreach ($theme in 'light', 'dark') {
        foreach ($shot in $shots) {
            $path = Join-Path $folder "$($shot.name)-$theme-$Glass.png"
            Use-Gallery "$($shot.args) --theme $theme --size medium --glass $Glass" { param($window) Save-Shot $window $path }
        }
    }
    "gpui: $($shots.Count * 2) ảnh kính $Glass, scale $scale"
    return
}
foreach ($size in 'small', 'medium', 'large') {
    foreach ($theme in 'light', 'dark') {
        foreach ($shot in $shots) {
            $path = if ($size -eq 'medium') { Join-Path $pairs "$($shot.name)-$theme-gpui.png" }
                    else { Join-Path $sizes "$($shot.name)-$theme-$size.png" }
            Use-Gallery "$($shot.args) --theme $theme --size $size" { param($window) Save-Shot $window $path }
        }
    }
}
"gpui: $($shots.Count * 6) ảnh, scale $scale"
