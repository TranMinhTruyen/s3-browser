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
    foreach ($need in 'CPUStartQPCTime', 'MsBetweenDisplayChange', 'ProcessID', 'SwapChainAddress') {
        if ($columns -notcontains $need) { throw "CSV thiếu cột $need" }
    }
    $pids = @{}
    foreach ($id in $meta.pids) { $pids["$id"] = $true }
    $inRange = @($rows | Where-Object {
        if (-not $pids[$_.ProcessID]) { return $false }
        $epoch = [double]$_.CPUStartQPCTime - $meta.qpcMs + $meta.epochMs
        $epoch -ge $meta.beginMs -and $epoch -le $meta.endMs
    })
    if (-not $inRange) { throw "$csv không có dòng nào của $($meta.side) trong khoảng đo: Báo cho planner (PresentMon không thấy cửa sổ)." }
    $chain = ($inRange | Group-Object SwapChainAddress | Sort-Object Count -Descending | Select-Object -First 1).Name
    # `DisplayedTime` = NA là khung không lên màn hình.
    $shown = @($inRange | Where-Object { $_.SwapChainAddress -eq $chain -and $_.MsBetweenDisplayChange -ne 'NA' -and $_.DisplayedTime -ne 'NA' })
    @($shown | Select-Object -Skip 1 | ForEach-Object { [double]$_.MsBetweenDisplayChange })
}

function Measure-Run($meta, [string]$csv) {
    $intervals = @(Get-Intervals $meta $csv)
    if (-not $intervals) { throw "$csv không đủ khung để tính" }
    $missed = 0
    foreach ($ms in $intervals) { if ($ms -gt 25) { $missed += [math]::Round($ms / 16.67) - 1 } }
    $stats = $intervals | Measure-Object -Average -Maximum
    [pscustomobject]@{
        zoom = $meta.zoom; scenario = $meta.scenario; side = $meta.side; run = $meta.run; frames = $intervals.Count
        missed = $missed; avgMs = $stats.Average; maxMs = $stats.Maximum; drawMaxMs = $meta.drawMaxMs; visibleTables = $meta.visibleTables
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
    foreach ($cell in $cells | Where-Object { $_.side -eq 'trial' }) {
        $react = $cells | Where-Object { $_.side -eq 'react' -and $_.zoom -eq $cell.zoom -and $_.scenario -eq $cell.scenario }
        if (-not $react) { continue }
        $failed = @()
        if (-not ($cell.missed -lt $react.missed -or ($react.missed -eq 0 -and $cell.missed -eq 0))) { $failed += 'khung lỡ' }
        if ($cell.avgMs -gt $react.avgMs) { $failed += 'trung bình' }
        if ($cell.drawMaxMs -gt 8.3) { $failed += 'drawMs' }
        $cell.verdict = if ($failed) { "KHÔNG ĐẠT: $($failed -join ', ')" } else { 'ĐẠT' }
    }
    $cells | Export-Csv (Join-Path $dir 'summary.csv') -NoTypeInformation -Encoding utf8
    $runs | Format-Table zoom, scenario, side, run, frames, missed, avgMs, maxMs | Out-String -Width 200 | Write-Host
    $cells | Format-Table | Out-String -Width 200 | Write-Host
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
            foreach ($scenario in $Scenarios) {
                $trialMeta = Save-Side 'trial' $zoom $scenario $run
                if (-not $TrialOnly) { Assert-Comparable $trialMeta (Save-Side 'react' $zoom $scenario $run) }
            }
        }
    } finally { if (-not $TrialOnly) { Stop-App } }
    Write-Host "xong lần $run"
}
Write-Host "Dữ liệu: $session"
Show-Summary $session
