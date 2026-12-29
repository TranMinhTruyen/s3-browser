# Đo ERD hiện tại (bản đo devtools) cùng dữ liệu với bản thử. Chỉ dừng cây process do script mở (theo id).
param(
    [int[]]$Tables = @(2000, 1000),
    [string[]]$Zooms = @('0.1', '1'),
    [int]$Runs = 3,
    [string]$Exe,
    # Chỉ chụp ảnh (schema $ShotTables bảng), không đo.
    [switch]$Shots,
    [int]$ShotTables = 200
)
$ErrorActionPreference = 'Stop'
# Tên bảng có dấu đi qua stdout của node.
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$root = Split-Path -Parent $PSScriptRoot
$repo = Split-Path -Parent (Split-Path -Parent $root)
$out = Join-Path $root 'out'
if (-not $Exe) { $Exe = Join-Path $repo 'build\bin\bench\S3Browser.exe' }
$trial = Join-Path $root 'target\x86_64-pc-windows-msvc\release\erd-gpui-trial.exe'
$mjs = Join-Path $PSScriptRoot 'measure-react.mjs'
foreach ($path in $Exe, $trial) { if (-not (Test-Path $path)) { throw "Chưa build: $(Split-Path $path -Leaf)" } }
if (Get-Process S3Browser -ErrorAction SilentlyContinue) { throw 'BLOCKED: đang có S3Browser.exe chạy, script không tắt nó.' }
New-Item -ItemType Directory -Force $out | Out-Null

. (Join-Path $PSScriptRoot 'react-app.ps1')

# Private WS (MB) của cả cây, tách process Go và WebView2; GPU như measure.ps1.
function Get-Memory([int]$rootId) {
    $tree = @(Get-Tree $rootId)
    $private = @{}
    Get-CimInstance Win32_PerfRawData_PerfProc_Process -Property IDProcess, WorkingSetPrivate |
        ForEach-Object { $private[[int]$_.IDProcess] = [double]$_.WorkingSetPrivate }
    $gpu = @(Get-CimInstance Win32_PerfRawData_GPUPerformanceCounters_GPUProcessMemory)
    $sum = @{ goMb = 0.0; webviewMb = 0.0; gpuDedMb = 0.0; gpuSharedMb = 0.0 }
    foreach ($p in $tree) {
        $key = if ($p.ProcessId -eq $rootId) { 'goMb' } else { 'webviewMb' }
        $sum[$key] += $private[[int]$p.ProcessId] / 1MB
        foreach ($g in $gpu | Where-Object { $_.Name -like "pid_$($p.ProcessId)_*" }) {
            $sum.gpuDedMb += $g.DedicatedUsage / 1MB
            $sum.gpuSharedMb += $g.SharedUsage / 1MB
        }
    }
    $sum.privateMb = $sum.goMb + $sum.webviewMb
    $sum
}

if ($Shots) {
    Initialize-Database $ShotTables
    foreach ($theme in 'light', 'dark') {
        foreach ($size in 'small', 'medium', 'large') {
            # Go giữ settings trong bộ nhớ, nên mỗi theme và cỡ phải mở app mới.
            $levels = if ($theme -eq 'light' -and $size -eq 'medium') { '1,0.1,0.3,2' } else { '1' }
            try {
                Start-App $ShotTables $theme $size
                Invoke-Step 'open' @() | Out-Null
                Invoke-Step 'shots' @('--theme', $theme, '--size', $size, '--zooms', $levels, '--out', (Join-Path $root 'report-images'), '--table', 'users_70')
            } finally { Stop-App }
        }
    }
    return
}

$rows = [System.Collections.Generic.List[object]]::new()
function Add-Row($tables, $zoom, $metric, $run, $value) {
    $rows.Add([pscustomobject]@{ tables = $tables; zoom = $zoom; metric = $metric; run = $run; value = [math]::Round([double]$value, 2) })
}
function Save-Rows {
    $rows | Export-Csv (Join-Path $out "react-runs.csv") -NoTypeInformation -Encoding utf8
    $rows | Group-Object tables, zoom, metric | ForEach-Object {
        $first = $_.Group[0]
        $sorted = @($_.Group.value | Sort-Object)
        [pscustomobject]@{ tables = $first.tables; zoom = $first.zoom; metric = $first.metric; median = $sorted[[int][math]::Floor($sorted.Count / 2)] }
    } | Export-Csv (Join-Path $out 'react-median.csv') -NoTypeInformation -Encoding utf8
}

foreach ($n in $Tables) {
    Initialize-Database $n
    foreach ($run in 1..$Runs) {
        try {
            Start-App $n
            Start-Sleep -Seconds 5
            $before = Get-Memory $script:app.Id
            $opened = Invoke-Step 'open' @()
            Add-Row $n '' 'openedBlank' $run $opened.openedBlank
            if (-not $opened.openedBlank) { Add-Row $n '' 'startToReadyMs' $run $opened.startToReadyMs }
            Start-Sleep -Seconds 10
            $after = Get-Memory $script:app.Id
            foreach ($key in $after.Keys) {
                Add-Row $n '' "before.$key" $run $before[$key]
                Add-Row $n '' "after.$key" $run $after[$key]
                Add-Row $n '' "added.$key" $run ($after[$key] - $before[$key])
            }
            # File của lần mở này: hai lần mở có thể xếp khác nhau.
            $positions = Join-Path $out "positions-$n.json"
            Invoke-Step 'positions' @('--tables', "$n", '--out', $positions) | Out-Null
            foreach ($zoom in $Zooms) {
                foreach ($scenario in 'pan', 'zoom', 'drag') {
                    $r = Invoke-Step 'bench' @('--zoom', $zoom, '--scenario', $scenario, '--positions', $positions)
                    foreach ($key in 'avgMs', 'p95Ms', 'maxMs', 'visibleTables', 'zoom') { Add-Row $n $zoom "$scenario.$key" $run $r.$key }
                }
            }
        } finally { Stop-App }
        Save-Rows
        Write-Host "xong tables=$n lần $run"
    }
}
