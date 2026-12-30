# Đo bản thử ERD. Mỗi phép đo chạy $Runs lần, CSV gồm từng lần và trung vị.
# Chỉ dừng process do chính script mở (theo id).
param(
    [int[]]$Tables = @(1000, 2000),
    [string[]]$Zooms = @('0.1', '1'),
    [int]$Runs = 3,
    [int]$SettleSeconds = 5,
    [switch]$CleanBuild
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'out'
$exe = Join-Path $root 'target\x86_64-pc-windows-msvc\release\erd-gpui-trial.exe'
if (-not (Test-Path $exe)) { throw 'Chưa có exe release, xem README.md' }
New-Item -ItemType Directory -Force $out | Out-Null

function Median($values) {
    $sorted = @($values | Sort-Object)
    $sorted[[int][math]::Floor($sorted.Count / 2)]
}

function Memory($id) {
    $private = (Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter "IDProcess=$id").WorkingSetPrivate
    $gpu = @(Get-CimInstance Win32_PerfRawData_GPUPerformanceCounters_GPUProcessMemory |
        Where-Object { $_.Name -like "pid_${id}_*" })
    @{
        privateMb   = [math]::Round($private / 1MB, 1)
        gpuDedMb    = [math]::Round(($gpu | Measure-Object DedicatedUsage -Sum).Sum / 1MB, 1)
        gpuSharedMb = [math]::Round(($gpu | Measure-Object SharedUsage -Sum).Sum / 1MB, 1)
    }
}

$rows = [System.Collections.Generic.List[object]]::new()
function Add-Row($tables, $zoom, $metric, $run, $value) {
    $rows.Add([pscustomobject]@{ tables = $tables; zoom = $zoom; metric = $metric; run = $run; value = $value })
}

foreach ($n in $Tables) {
    foreach ($zoom in $Zooms) {
        foreach ($run in 1..$Runs) {
            $ready = Join-Path $out 'ready.json'
            Remove-Item $ready -ErrorAction SilentlyContinue
            $p = Start-Process $exe -PassThru -ArgumentList "--tables $n --zoom $zoom --ready-file `"$ready`""
            try {
                $deadline = (Get-Date).AddSeconds(120)
                while (-not (Test-Path $ready)) {
                    if ($p.HasExited) { throw "process thoát sớm, mã $($p.ExitCode)" }
                    if ((Get-Date) -gt $deadline) { throw 'quá 120 s chưa thấy sơ đồ' }
                    Start-Sleep -Milliseconds 200
                }
                Start-Sleep -Seconds $SettleSeconds
                $json = Get-Content $ready -Raw | ConvertFrom-Json
                Add-Row $n $zoom 'startToReadyMs' $run $json.startToReadyMs
                Add-Row $n $zoom 'layoutMs' $run $json.layoutMs
                $memory = Memory $p.Id
                foreach ($key in 'privateMb', 'gpuDedMb', 'gpuSharedMb') { Add-Row $n $zoom $key $run $memory[$key] }
            } finally {
                if (-not $p.HasExited) { Stop-Process -Id $p.Id; $p.WaitForExit() }
            }
            foreach ($scenario in 'pan', 'zoom', 'drag') {
                $file = Join-Path $out 'bench.json'
                Remove-Item $file -ErrorAction SilentlyContinue
                $p = Start-Process $exe -PassThru -ArgumentList "--tables $n --zoom $zoom --bench $scenario --out `"$file`""
                $null = $p.Handle
                if (-not $p.WaitForExit(600000)) { Stop-Process -Id $p.Id; throw "bench $scenario quá 600 s" }
                if ($p.ExitCode -ne 0) { throw "bench $scenario thoát mã $($p.ExitCode)" }
                $json = Get-Content $file -Raw | ConvertFrom-Json
                foreach ($key in 'avgMs', 'p95Ms', 'maxMs', 'visibleTables') {
                    Add-Row $n $zoom "$scenario.$key" $run $json.$key
                }
            }
            Write-Host "xong tables=$n zoom=$zoom lần $run"
        }
    }
}

Add-Row 0 '' 'exeMb' 1 ([math]::Round((Get-Item $exe).Length / 1MB, 2))
if ($CleanBuild) {
    $target = Join-Path ([IO.Path]::GetTempPath()) "erd-trial-build-$PID"
    $env:CARGO_TARGET_DIR = $target
    try {
        $time = Measure-Command {
            cmd /c "cargo build --release --locked --features measure --manifest-path `"$root\Cargo.toml`" --target x86_64-pc-windows-msvc >nul 2>&1"
        }
        if ($LASTEXITCODE -ne 0) { throw 'build sạch lỗi' }
        Add-Row 0 '' 'cleanBuildS' 1 ([math]::Round($time.TotalSeconds, 1))
    } finally {
        Remove-Item Env:CARGO_TARGET_DIR
        Remove-Item $target -Recurse -Force -ErrorAction SilentlyContinue
    }
}

$rows | Export-Csv (Join-Path $out 'runs.csv') -NoTypeInformation -Encoding utf8
$rows | Group-Object tables, zoom, metric | ForEach-Object {
    $first = $_.Group[0]
    [pscustomobject]@{ tables = $first.tables; zoom = $first.zoom; metric = $first.metric; median = Median $_.Group.value }
} | Export-Csv (Join-Path $out 'median.csv') -NoTypeInformation -Encoding utf8
