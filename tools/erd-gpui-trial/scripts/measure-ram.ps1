# Đo RAM (Private Working Set) của bản thử. Mỗi ca chạy $Runs lần, mỗi lần một process mới.
# Chỉ đo và dừng process do chính script mở.
param(
    [Parameter(Mandatory)][string]$Label,
    [string[]]$Zooms = @('0.3', '1'),
    [int]$Tables = 2000,
    [int]$Runs = 3,
    [string]$Features = '',
    # Số nấc phóng to của ca `zoom-through`; thu nhỏ gấp đôi.
    [int]$Notches = 20
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
# `-File` truyền `'0.3','1'` thành một chuỗi.
$Zooms = @($Zooms -split ',')
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'out'
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $root 'target' }
$exe = Join-Path $target 'x86_64-pc-windows-msvc\release\erd-gpui-trial.exe'
New-Item -ItemType Directory -Force $out | Out-Null

Add-Type -AssemblyName System.Drawing
Add-Type -Name Win -Namespace Erd -ReferencedAssemblies System.Drawing -UsingNamespace System.Drawing -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window, out RECT rect);
[DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr window, ref Point point);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr wparam, IntPtr lparam);
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window, IntPtr hdc, uint flags);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);
'@
# Toạ độ chuột và ảnh chụp đều tính bằng pixel thật.
$null = [Erd.Win]::SetProcessDPIAware()

function Read-Pws([int]$id) {
    $row = Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter "IDProcess=$id"
    if (-not $row) { throw 'không đọc được PWS: process đã thoát' }
    [math]::Round($row.WorkingSetPrivate / 1MB, 1)
}

# Lấy mẫu ở runspace riêng để truy vấn CIM không làm khựng chuyển động.
function Start-Sampler([int]$id) {
    $state = [hashtable]::Synchronized(@{ stop = $false; peak = [double]0 })
    $shell = [PowerShell]::Create().AddScript({
        param($id, $state)
        $clock = [Diagnostics.Stopwatch]::StartNew()
        while (-not $state.stop) {
            $clock.Restart()
            $row = Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter "IDProcess=$id"
            if ($row) { $state.peak = [math]::Max($state.peak, $row.WorkingSetPrivate / 1MB) }
            $rest = 200 - $clock.ElapsedMilliseconds
            if ($rest -gt 0) { Start-Sleep -Milliseconds $rest }
        }
    }).AddArgument($id).AddArgument($state)
    @{ shell = $shell; state = $state; job = $shell.BeginInvoke() }
}

function Stop-Sampler($sampler) {
    $sampler.state.stop = $true
    $null = $sampler.shell.EndInvoke($sampler.job)
    $sampler.shell.Dispose()
    [math]::Round($sampler.state.peak, 1)
}

function Get-ClientSize($window) {
    $rect = New-Object Erd.Win+RECT
    if (-not [Erd.Win]::GetClientRect($window, [ref]$rect) -or $rect.Right -le 0) { throw 'cửa sổ không mở được: không có vùng vẽ' }
    @{ width = $rect.Right; height = $rect.Bottom }
}

function Get-Shot($window) {
    $size = Get-ClientSize $window
    $bitmap = [System.Drawing.Bitmap]::new($size.width, $size.height)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $hdc = $graphics.GetHdc()
    # PW_CLIENTONLY | PW_RENDERFULLCONTENT: lấy được nội dung của swap chain DirectX.
    $ok = [Erd.Win]::PrintWindow($window, $hdc, 3)
    $graphics.ReleaseHdc($hdc)
    $graphics.Dispose()
    if (-not $ok) { throw 'không chụp được cửa sổ' }
    $bitmap
}

function Save-Shot($window, [string]$name) {
    $bitmap = Get-Shot $window
    $bitmap.Save((Join-Path $out $name))
    $bitmap.Dispose()
}

# Điểm nền trống để kéo: ô 13x13 một màu nền, gần giữa sơ đồ nhất. Ở 2000 bảng, fit bị chặn ở
# zoom nhỏ nhất nên không có lề trống cố định, và lưới cách nhau 10 px nên ô không thể một màu.
# `page`, `grid`, `grid_major` của theme sáng (`src/theme/tokens.rs`).
$emptyColors = @('0xFFF5F5F7', '0xFFEBEBEE', '0xFFDCDCE0' | ForEach-Object { [int]$_ })
function Find-Background($window) {
    $bitmap = Get-Shot $window
    try {
        $points = foreach ($x in 0..40) {
            foreach ($y in 0..40) {
                [pscustomobject]@{
                    x = [int]($bitmap.Width * (0.2 + 0.6 * $x / 40)); y = [int]($bitmap.Height * (0.2 + 0.6 * $y / 40))
                }
            }
        }
        $near = $points | Sort-Object { [math]::Abs($_.x - 0.4 * $bitmap.Width) + [math]::Abs($_.y - 0.5 * $bitmap.Height) }
        foreach ($point in $near) {
            $free = $true
            :patch foreach ($dx in -6..6) {
                foreach ($dy in -6..6) {
                    if ($emptyColors -notcontains $bitmap.GetPixel($point.x + $dx, $point.y + $dy).ToArgb()) { $free = $false; break patch }
                }
            }
            if ($free) { return $point }
        }
        throw 'không tìm được vùng nền trống để kéo'
    } finally { $bitmap.Dispose() }
}

function Send-Mouse($window, [uint32]$message, [int]$wparam, [int]$x, [int]$y) {
    $lparam = ($y -shl 16) -bor ($x -band 0xFFFF)
    if (-not [Erd.Win]::PostMessage($window, $message, [IntPtr]$wparam, [IntPtr]$lparam)) { throw 'PostMessage lỗi' }
}

# Kéo nền 10 lượt qua lại 300 px trong 5 s.
function Invoke-Pan($window, [string]$shot) {
    $from = Find-Background $window
    Send-Mouse $window 0x200 0 $from.x $from.y
    Start-Sleep -Milliseconds 100
    Send-Mouse $window 0x201 1 $from.x $from.y
    $clock = [Diagnostics.Stopwatch]::StartNew()
    while ($clock.ElapsedMilliseconds -lt 5000) {
        $phase = ($clock.ElapsedMilliseconds % 500) / 500.0
        $x = $from.x + [int](300 * (1 - [math]::Abs(2 * $phase - 1)))
        Send-Mouse $window 0x200 1 $x $from.y
        # Một ảnh giữa lượt đầu, để thấy kéo bằng PostMessage có tác dụng.
        if ($shot -and $clock.ElapsedMilliseconds -ge 200) {
            Start-Sleep -Milliseconds 100
            Save-Shot $window $shot
            $shot = ''
        }
        Start-Sleep -Milliseconds 15
    }
    Send-Mouse $window 0x200 1 $from.x $from.y
    Send-Mouse $window 0x202 0 $from.x $from.y
}

# $Notches nấc phóng to rồi gấp đôi thu nhỏ, ở giữa sơ đồ.
function Invoke-ZoomThrough($window, [string]$shot) {
    $size = Get-ClientSize $window
    # Giữa phần bên phải thanh bên (18%).
    $middle = [System.Drawing.Point]::new([int]($size.width * 0.59), [int]($size.height * 0.5))
    Send-Mouse $window 0x200 0 $middle.X $middle.Y
    # WM_MOUSEWHEEL nhận toạ độ màn hình.
    if (-not [Erd.Win]::ClientToScreen($window, [ref]$middle)) { throw 'ClientToScreen lỗi' }
    foreach ($notch in 1..(3 * $Notches)) {
        $delta = if ($notch -le $Notches) { 120 } else { -120 }
        Send-Mouse $window 0x20A ($delta -shl 16) $middle.X $middle.Y
        Start-Sleep -Milliseconds 100
        if ($notch -eq $Notches -and $shot) { Save-Shot $window $shot }
    }
}

# Một lần đo của một ca; $shot chỉ có ở lần đầu.
function Measure-Case([string]$case, [bool]$shot) {
    $arguments = "--tables $Tables --seed 1"
    if ($case -like 'zoom *') { $arguments += " --zoom $($case.Substring(5))" }
    $process = Start-Process $exe -PassThru -ArgumentList $arguments
    $sampler = $null
    try {
        Start-Sleep -Seconds 15
        $process.Refresh()
        if ($process.HasExited) { throw "cửa sổ không mở được: process thoát mã $($process.ExitCode)" }
        $window = $process.MainWindowHandle
        if ($window -eq [IntPtr]::Zero) { throw 'cửa sổ không mở được sau 15 s' }
        if ($case -ne 'pan' -and $case -ne 'zoom-through') {
            return @{ pwsMb = Read-Pws $process.Id; peakMb = $null }
        }
        # Cửa sổ không hoạt động thì hoãn vẽ.
        $null = [Erd.Win]::SetForegroundWindow($window)
        $sampler = Start-Sampler $process.Id
        $name = if ($shot) { "ram-$Label-$case.png" } else { '' }
        if ($case -eq 'pan') { Invoke-Pan $window $name } else { Invoke-ZoomThrough $window $name }
        Start-Sleep -Seconds 5
        $pws = Read-Pws $process.Id
        $peak = Stop-Sampler $sampler
        $sampler = $null
        @{ pwsMb = $pws; peakMb = [math]::Max($peak, $pws) }
    } finally {
        if ($sampler) { $null = Stop-Sampler $sampler }
        if (-not $process.HasExited) { Stop-Process -Id $process.Id; $process.WaitForExit() }
    }
}

function Median($values) {
    $sorted = @($values | Sort-Object)
    $sorted[[int][math]::Floor($sorted.Count / 2)]
}

function Assert-Unlocked {
    $session = (Get-Process -Id $PID).SessionId
    if (Get-Process LogonUI -ErrorAction SilentlyContinue | Where-Object SessionId -eq $session) { throw 'màn hình đang khoá' }
}

try {
    $build = 'cargo build --release --locked --target x86_64-pc-windows-msvc'
    if ($Features) { $build += " --features $Features" }
    Push-Location $root
    try { cmd /c "$build 2>&1" | Out-Host } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw 'build lỗi' }

    # ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
    $null = [Erd.Win]::SetThreadExecutionState([uint32]'0x80000003')
    $cases = @('fit') + @($Zooms | ForEach-Object { "zoom $_" }) + @('pan', 'zoom-through')
    $rows = foreach ($case in $cases) {
        foreach ($run in 1..$Runs) {
            Assert-Unlocked
            $result = Measure-Case $case ($run -eq 1)
            Write-Host "$case lần $run PWS $($result.pwsMb) MB, đỉnh $($result.peakMb) MB"
            [pscustomobject]@{ label = $Label; case = $case; run = $run; pwsMb = $result.pwsMb; peakMb = $result.peakMb }
        }
    }
    $rows | Export-Csv (Join-Path $out "ram-$Label.csv") -NoTypeInformation -Encoding utf8
    $rows | Group-Object case | ForEach-Object {
        $peaks = @($_.Group.peakMb | Where-Object { $null -ne $_ })
        [pscustomobject]@{
            case = $_.Name; pwsMb = Median $_.Group.pwsMb; peakMb = if ($peaks) { Median $peaks } else { $null }
        }
    } | Format-Table -AutoSize | Out-String | Write-Host
} catch {
    Write-Host "LỖI: $($_.Exception.Message)"
    exit 1
} finally {
    $null = [Erd.Win]::SetThreadExecutionState([uint32]'0x80000000')
}
