# So độ mượt bản thử và ERD React bằng PresentMon, cùng vị trí bảng. Chỉ dừng process do script mở (theo id).
param(
    [string]$PresentMon,
    [int]$Runs = 5,
    [string[]]$Zooms = @('0.1', '1'),
    [string[]]$Scenarios = @('pan', 'zoom', 'drag'),
    [int]$Tables = 2000,
    [switch]$TrialOnly,
    # Chỉ tính lại bảng từ thư mục của một lần đo, không mở gì.
    [string]$Analyze
)
$ErrorActionPreference = 'Stop'
# Tiếng Việt, và tên bảng có dấu đi qua stdout của node.
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$root = Split-Path -Parent $PSScriptRoot
$repo = Split-Path -Parent (Split-Path -Parent $root)
$out = Join-Path $root 'out'
$Exe = Join-Path $repo 'build\bin\bench\S3Browser.exe'
$trial = Join-Path $root 'target\x86_64-pc-windows-msvc\release\erd-gpui-trial.exe'
$mjs = Join-Path $PSScriptRoot 'measure-react.mjs'
# Nhịp màn hình 120 Hz.
$frameMs = 1000.0 / 120
if (-not $PresentMon) { $PresentMon = Join-Path $out 'tools\PresentMon.exe' }
# `-File` truyền `'0.1','1'` thành một chuỗi.
$Zooms = @($Zooms -split ',')
$Scenarios = @($Scenarios -split ',')

function Stop-Blocked([string]$reason) { Write-Host "BLOCKED: $reason"; exit 2 }

function Assert-Idle {
    $names = @(Get-Process S3Browser, S3Browser-dev, erd-gpui-trial -ErrorAction SilentlyContinue | ForEach-Object ProcessName)
    if ($names) { Stop-Blocked "đang chạy $($names -join ', ') không do script mở; script không tắt nó." }
}

function Get-Median([double[]]$values) {
    $sorted = @($values | Sort-Object)
    ($sorted[[int][math]::Floor(($sorted.Count - 1) / 2)] + $sorted[[int][math]::Floor($sorted.Count / 2)]) / 2
}

# Khoảng cách các khung đã hiển thị của một lần đo, cùng luật cho hai bên.
function Get-Intervals($meta, [string]$csv) {
    $rows = @(Import-Csv $csv)
    if (-not $rows) { throw "$csv không có dòng nào: Báo cho planner (PresentMon không thấy cửa sổ)." }
    $columns = $rows[0].PSObject.Properties.Name
    foreach ($need in 'CPUStartQPCTimeInMs', 'MsBetweenDisplayChange', 'ProcessID', 'SwapChainAddress') {
        if ($columns -notcontains $need) { throw "CSV thiếu cột $need" }
    }
    $pids = @{}
    foreach ($id in $meta.pids) { $pids["$id"] = $true }
    $inRange = @($rows | Where-Object {
        if (-not $pids[$_.ProcessID]) { return $false }
        $epoch = [double]$_.CPUStartQPCTimeInMs - $meta.qpcMs + $meta.epochMs
        $epoch -ge $meta.beginMs -and $epoch -le $meta.endMs
    })
    if (-not $inRange) { throw "$csv không có dòng nào của $($meta.side) trong khoảng đo: Báo cho planner (PresentMon không thấy cửa sổ)." }
    $chain = ($inRange | Group-Object SwapChainAddress | Sort-Object Count -Descending | Select-Object -First 1).Name
    # `MsBetweenDisplayChange` = NA là khung không lên màn hình.
    $ofChain = @($inRange | Where-Object { $_.SwapChainAddress -eq $chain })
    $shown = @($ofChain | Where-Object { $_.MsBetweenDisplayChange -ne 'NA' })
    @{
        ms = @($shown | Select-Object -Skip 1 | ForEach-Object { [double]$_.MsBetweenDisplayChange })
        # Tỉ lệ tính trên mọi dòng của swap chain, trước khi lọc NA.
        naPct = [math]::Round(100.0 * ($ofChain.Count - $shown.Count) / $ofChain.Count, 1)
    }
}

function Measure-Run($meta, [string]$csv) {
    $read = Get-Intervals $meta $csv
    $intervals = $read.ms
    # NA quá nửa: cửa sổ bị che hay màn hình tắt, không phải số của bên đó.
    $valid = $read.naPct -le 50
    $missed = $null
    $stats = $null
    if ($intervals) {
        $missed = 0
        foreach ($ms in $intervals) { if ($ms -gt 1.5 * $frameMs) { $missed += [math]::Round($ms / $frameMs) - 1 } }
        $stats = $intervals | Measure-Object -Average -Maximum
    } elseif ($valid) { throw "$csv không đủ khung để tính" }
    [pscustomobject]@{
        zoom = $meta.zoom; scenario = $meta.scenario; side = $meta.side; run = $meta.run; frames = $intervals.Count
        missed = $missed; avgMs = $stats.Average; maxMs = $stats.Maximum; drawMaxMs = $meta.drawMaxMs; visibleTables = $meta.visibleTables
        naPct = $read.naPct; valid = $valid
    }
}

# Hai bên phải vẽ cùng khung nhìn thì số mới so được.
function Assert-Comparable($trialMeta, $reactMeta) {
    $limit = [math]::Max(1, 0.02 * $reactMeta.visibleTables)
    $same = [math]::Abs($trialMeta.view.width - $reactMeta.view.width) -le 1 -and
        [math]::Abs($trialMeta.view.height - $reactMeta.view.height) -le 1 -and
        $trialMeta.center -ceq $reactMeta.center -and
        [math]::Abs($trialMeta.actualZoom - $reactMeta.actualZoom) -lt 0.001 -and
        [math]::Abs($trialMeta.visibleTables - $reactMeta.visibleTables) -le $limit
    if ($same) { return }
    $pair = ($trialMeta, $reactMeta | Select-Object side, zoom, scenario, run, view, center, actualZoom, visibleTables | ConvertTo-Json -Compress)
    throw "Lần đo không hợp lệ, Báo cho planner: $pair"
}

function Read-Json([string]$path) { Get-Content -Raw -Encoding utf8 $path | ConvertFrom-Json }

function Show-Summary([string]$dir) {
    $metas = @(Get-ChildItem $dir -Filter '*.run.json' | ForEach-Object {
        $meta = Read-Json $_.FullName
        $meta | Add-Member csv ($_.FullName -replace '\.run\.json$', '.csv') -PassThru
    })
    if (-not $metas) { throw "Không có lần đo nào trong $dir" }
    foreach ($react in $metas | Where-Object { $_.side -eq 'react' }) {
        $pair = $metas | Where-Object { $_.side -eq 'trial' -and $_.zoom -eq $react.zoom -and $_.scenario -eq $react.scenario -and $_.run -eq $react.run }
        Assert-Comparable $pair $react
    }
    $runs = @($metas | ForEach-Object { Measure-Run $_ $_.csv })
    $runs | Export-Csv (Join-Path $dir 'runs.csv') -NoTypeInformation -Encoding utf8
    $cells = @($runs | Group-Object zoom, scenario, side | ForEach-Object {
        $first = $_.Group[0]
        $draw = $null
        if ($first.side -eq 'trial') { $draw = [math]::Round(($_.Group | Measure-Object drawMaxMs -Maximum).Maximum, 1) }
        [pscustomobject]@{
            zoom = $first.zoom; scenario = $first.scenario; side = $first.side; runs = $_.Count
            missed = ($_.Group | Measure-Object missed -Sum).Sum
            avgMs = [math]::Round((Get-Median $_.Group.avgMs), 1)
            maxMs = [math]::Round((Get-Median $_.Group.maxMs), 1)
            drawMaxMs = $draw
            visibleTables = $first.visibleTables
            verdict = ''
        }
    })
    $invalid = @($runs | Where-Object { -not $_.valid })
    foreach ($cell in $cells | Where-Object { $_.side -eq 'trial' }) {
        if ($invalid | Where-Object { $_.zoom -eq $cell.zoom -and $_.scenario -eq $cell.scenario }) {
            $cell.verdict = 'KHÔNG CHẤM: có lần không hợp lệ'
            continue
        }
        $react = $cells | Where-Object { $_.side -eq 'react' -and $_.zoom -eq $cell.zoom -and $_.scenario -eq $cell.scenario }
        if (-not $react) { continue }
        $failed = @()
        if (-not ($cell.missed -lt $react.missed -or ($react.missed -eq 0 -and $cell.missed -eq 0))) { $failed += 'khung lỡ' }
        if ($cell.avgMs -gt $react.avgMs) { $failed += 'trung bình' }
        if ($cell.drawMaxMs -gt 8.3) { $failed += 'drawMs' }
        $cell.verdict = if ($failed) { "KHÔNG ĐẠT: $($failed -join ', ')" } else { 'ĐẠT' }
    }
    $cells | Export-Csv (Join-Path $dir 'summary.csv') -NoTypeInformation -Encoding utf8
    $runs | Format-Table zoom, scenario, side, run, frames, missed, avgMs, maxMs, naPct, valid | Out-String -Width 200 | Write-Host
    $cells | Format-Table | Out-String -Width 200 | Write-Host
    if ($invalid) {
        Write-Host 'Lần không hợp lệ:'
        $invalid | Format-Table side, zoom, scenario, run, naPct | Out-String -Width 200 | Write-Host
    }
}

if ($Analyze) { Show-Summary (Resolve-Path $Analyze).Path; return }

if (-not (Test-Path $PresentMon)) {
    Write-Host 'Cần hỏi người dùng: tải bản console của PresentMon từ trang Releases của GameTechDev/PresentMon, đặt vào gt/out/tools/PresentMon.exe hoặc truyền -PresentMon.'
    Stop-Blocked 'không có PresentMon'
}
$needed = if ($TrialOnly) { @($trial) } else { @($trial, $Exe) }
foreach ($path in $needed) { if (-not (Test-Path $path)) { throw "Chưa build: $(Split-Path $path -Leaf)" } }
$positions = Join-Path $out "positions-$Tables.json"
if ($TrialOnly -and -not (Test-Path $positions)) { throw "Chưa có out/positions-$Tables.json: chạy measure-react.ps1 trước." }
$rates = @(Get-CimInstance Win32_VideoController | ForEach-Object CurrentRefreshRate | Where-Object { $_ })
if (-not $rates) { Write-Warning 'Không đọc được tần số màn hình: tự kiểm màn hình đang ở 120 Hz.' }
elseif ($rates | Where-Object { $_ -lt 119 -or $_ -gt 121 }) { Stop-Blocked "màn hình không ở 120 Hz (đọc được $($rates -join ', ') Hz)" }
Assert-Idle
$session = Join-Path $out "smooth\$(Get-Date -Format 'yyyyMMdd-HHmmss')"
New-Item -ItemType Directory -Force $session | Out-Null
if (-not $TrialOnly) {
    . (Join-Path $PSScriptRoot 'react-app.ps1')
    Initialize-Database $Tables
}

# Chạy $bench trong lúc PresentMon ghi $csv; trả kết quả của $bench kèm cặp mốc đổi QPC sang epoch.
function Invoke-Recorded([string]$csv, [scriptblock]$bench) {
    $log = "$csv.log"
    $arguments = "--session_name erd-smooth --stop_existing_session --qpc_time_ms --no_console_stats --timed 40 --terminate_after_timed --output_file `"$csv`""
    $recorder = Start-Process $PresentMon -ArgumentList $arguments -PassThru -NoNewWindow -RedirectStandardError $log -RedirectStandardOutput "$csv.out"
    $null = $recorder.Handle
    try {
        Start-Sleep -Seconds 2
        if ($recorder.HasExited) {
            $reason = "$(Get-Content -Raw $log)$(Get-Content -Raw "$csv.out")"
            if ($reason -match 'denied|Performance Log Users') {
                Stop-Blocked 'PresentMon bị từ chối quyền: chạy lại từ terminal quyền admin, hoặc thêm tài khoản vào nhóm "Performance Log Users" rồi đăng nhập lại.'
            }
            throw "PresentMon thoát sớm: $reason"
        }
        $clock = @{
            qpcMs = [Diagnostics.Stopwatch]::GetTimestamp() * 1000.0 / [Diagnostics.Stopwatch]::Frequency
            epochMs = ([DateTime]::UtcNow.Ticks - [DateTime]::new(1970, 1, 1).Ticks) / 10000.0
        }
        $result = & $bench
        if ($recorder.HasExited) { throw 'Lần đo không hợp lệ: bench xong sau khi PresentMon đã dừng.' }
        if (-not $recorder.WaitForExit(60000)) { throw 'PresentMon không tự thoát' }
        $result + $clock
    } finally {
        if (-not $recorder.HasExited) { Stop-Process -Id $recorder.Id -Force -ErrorAction SilentlyContinue }
    }
}

function Invoke-Trial([string]$base, [string]$zoom, [string]$scenario) {
    $arguments = "--tables $Tables --zoom $zoom --bench $scenario --out `"$base.json`" --positions `"$positions`" --frames `"$base.trace.json`""
    $process = Start-Process $trial -ArgumentList $arguments -PassThru
    $null = $process.Handle
    if (-not $process.WaitForExit(600000)) { Stop-Process -Id $process.Id; throw "bench $scenario quá 600 s" }
    if ($process.ExitCode -ne 0) { throw "bench $scenario thoát mã $($process.ExitCode)" }
    $trace = Read-Json "$base.trace.json"
    @{
        pids = @($process.Id); beginMs = $trace.beginMs; endMs = $trace.endMs
        view = @{ width = $trace.viewWidth; height = $trace.viewHeight }; center = $trace.center
        actualZoom = (Read-Json "$base.json").zoom; visibleTables = $trace.visibleTables
        drawMaxMs = ($trace.frames | Measure-Object drawMs -Maximum).Maximum
    }
}

function Invoke-React([string]$base, [string]$zoom, [string]$scenario) {
    $r = Invoke-Step 'bench' @('--zoom', $zoom, '--scenario', $scenario, '--positions', $positions)
    $r | ConvertTo-Json | Set-Content -Encoding utf8 "$base.json"
    @{
        pids = @(Get-Tree $script:app.Id | ForEach-Object { [int]$_.ProcessId }); beginMs = $r.beginMs; endMs = $r.endMs
        view = $r.view; center = $r.center; actualZoom = $r.zoom; visibleTables = $r.visibleTables; drawMaxMs = $null
    }
}

# Một bên của một ô: đo, lưu mô tả lần đo cạnh CSV rồi trả lại.
function Save-Side([string]$side, [string]$zoom, [string]$scenario, [int]$run) {
    $base = Join-Path $session "$side-z$zoom-$scenario-$run"
    $meta = Invoke-Recorded "$base.csv" {
        if ($side -eq 'trial') { Invoke-Trial $base $zoom $scenario } else { Invoke-React $base $zoom $scenario }
    }
    $meta += @{ side = $side; zoom = $zoom; scenario = $scenario; run = $run }
    $meta | ConvertTo-Json | Set-Content -Encoding utf8 "$base.run.json"
    Read-Json "$base.run.json"
}

# Đo một ô. Một bên không hợp lệ thì đo lại cả cặp đúng một lần.
function Measure-Pair([string]$zoom, [string]$scenario, [int]$run) {
    $sides = if ($TrialOnly) { @('trial') } else { @('trial', 'react') }
    foreach ($attempt in 1, 2) {
        $metas = @(foreach ($side in $sides) { Save-Side $side $zoom $scenario $run })
        if (-not $TrialOnly) { Assert-Comparable $metas[0] $metas[1] }
        $invalid = @($metas | ForEach-Object {
            Measure-Run $_ (Join-Path $session "$($_.side)-z$zoom-$scenario-$run.csv")
        } | Where-Object { -not $_.valid })
        if (-not $invalid) { return }
        $reason = ($invalid | ForEach-Object { "$($_.side) z$zoom $scenario lần $run NA $($_.naPct)%" }) -join ', '
        if ($attempt -eq 2) { Stop-Blocked "cửa sổ đo bị che hay màn hình tắt ($reason)." }
        Write-Warning "Đo lại cặp: $reason"
        $aside = Join-Path $session 'invalid'
        New-Item -ItemType Directory -Force $aside | Out-Null
        Move-Item (Join-Path $session "*-z$zoom-$scenario-$run.*") $aside
    }
}

# Giữ màn hình sáng trong lúc đo, không đổi cài đặt nguồn điện.
$power = Add-Type -Name Power -Namespace Erd -PassThru -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
# ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
if (-not $power::SetThreadExecutionState([uint32]'0x80000003')) { Write-Warning 'Không giữ được màn hình sáng.' }
try {
    foreach ($run in 1..$Runs) {
        Assert-Idle
        try {
            if (-not $TrialOnly) {
                Start-App $Tables
                Invoke-Step 'open' @() | Out-Null
                # Vị trí của đúng phiên React này.
                $positions = Join-Path $session "positions-$Tables-$run.json"
                Invoke-Step 'positions' @('--tables', "$Tables", '--out', $positions) | Out-Null
            }
            foreach ($zoom in $Zooms) {
                foreach ($scenario in $Scenarios) { Measure-Pair $zoom $scenario $run }
            }
        } finally { if (-not $TrialOnly) { Stop-App } }
        Write-Host "xong lần $run"
    }
} finally { $null = $power::SetThreadExecutionState([uint32]'0x80000000') }
Write-Host "Dữ liệu: $session"
Show-Summary $session
