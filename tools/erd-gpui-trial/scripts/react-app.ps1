# Phần chung của measure-react.ps1 và measure-smooth.ps1, nạp bằng dot-source.
# Script gọi phải có sẵn: $repo, $out, $trial, $mjs, $Exe.

$compose = Get-Content (Join-Path $repo 'test-env\docker-compose.yml') -Raw
$password = if ($env:DB_PASSWORD) { $env:DB_PASSWORD } else { [regex]::Match($compose, 'POSTGRES_PASSWORD: \$\{DB_PASSWORD:-([^}]+)\}').Groups[1].Value }
$dbPort = if ($env:POSTGRES_PORT) { $env:POSTGRES_PORT } else { [regex]::Match($compose, '\$\{POSTGRES_PORT:-(\d+)\}:5432').Groups[1].Value }

function Initialize-Database([int]$n) {
    $name = "erd$n"
    $found = docker exec s3b-test-postgres psql -U postgres -tAc "select 1 from pg_database where datname='$name'"
    if ($found) { return }
    $sql = Join-Path $out "$name.sql"
    & $trial --emit-sql $sql --tables $n --seed 1 | Out-Null
    if (-not (Test-Path $sql)) { Start-Sleep -Seconds 5 }
    docker exec s3b-test-postgres psql -U postgres -qc "create database $name" | Out-Null
    cmd /c "docker exec -i s3b-test-postgres psql -U postgres -d $name -q -v ON_ERROR_STOP=1 -1 < `"$sql`" >nul"
    if ($LASTEXITCODE -ne 0) { throw "nạp $name lỗi" }
}

function Get-Tree([int]$rootId) {
    $all = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CommandLine)
    $seen = @{ $rootId = $true }
    $queue = [System.Collections.Generic.Queue[int]]::new()
    $queue.Enqueue($rootId)
    while ($queue.Count -gt 0) {
        $id = $queue.Dequeue()
        $all | Where-Object { $_.ProcessId -eq $id }
        foreach ($c in $all | Where-Object { $_.ParentProcessId -eq $id }) {
            if (-not $seen[[int]$c.ProcessId]) { $seen[[int]$c.ProcessId] = $true; $queue.Enqueue([int]$c.ProcessId) }
        }
    }
}

function Invoke-Step([string]$step, [string[]]$more) {
    $env:ERD_PG_PASSWORD = $password
    $ErrorActionPreference = 'Continue'
    try { $lines = & node $mjs $step --port $script:port --errorShot (Join-Path $out 'react-error.png') @more 2>&1 | ForEach-Object { "$_" } }
    finally { Remove-Item Env:ERD_PG_PASSWORD }
    if ($LASTEXITCODE -ne 0) { throw "bước $step lỗi: $(($lines | Select-Object -First 25) -join "`n")" }
    @($lines)[-1] | ConvertFrom-Json
}

function Start-App([int]$n, [string]$theme = 'light', [string]$size = 'medium') {
    $script:appData = Join-Path ([IO.Path]::GetTempPath()) "erd-react-$PID-$([guid]::NewGuid().ToString('N'))"
    $data = Join-Path $script:appData 'S3Browser'
    New-Item -ItemType Directory -Force $data | Out-Null
    $settings = @{ theme = $theme; font = 'segoe-ui'; size = $size; language = 'en'; launchOnStartup = $false; autoUpdate = $false; betaUpdate = $false }
    [IO.File]::WriteAllText((Join-Path $data 'settings.json'), ($settings | ConvertTo-Json -Compress))
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
    $listener.Start(); $script:port = $listener.LocalEndpoint.Port; $listener.Stop()
    $saved = $env:APPDATA
    try {
        $env:APPDATA = $script:appData
        $env:S3B_BENCH_CDP_PORT = "$script:port"
        $script:app = Start-Process $Exe -PassThru -WorkingDirectory (Split-Path $Exe) `
            -RedirectStandardOutput "$script:appData\app.out" -RedirectStandardError "$script:appData\app.err"
    } finally {
        $env:APPDATA = $saved
        Remove-Item Env:S3B_BENCH_CDP_PORT
    }
    $browser = $null
    for ($i = 0; $i -lt 60 -and -not $browser; $i++) {
        Start-Sleep -Seconds 1
        $browser = Get-Tree $script:app.Id | Where-Object { $_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine -match '--user-data-dir=' -and $_.CommandLine -notmatch '--type=' } | Select-Object -First 1
    }
    if (-not $browser) { throw 'không thấy WebView2' }
    if ($browser.CommandLine -notlike "*$script:appData*") { throw 'user data của WebView2 không nằm trong thư mục tạm' }
    Start-Sleep -Seconds 5
    Invoke-Step 'connect' @('--database', "erd$n", '--user', 'postgres', '--dbPort', $dbPort) | Out-Null
}

function Stop-App {
    if (-not $script:app) { return }
    $ids = @(Get-Tree $script:app.Id | ForEach-Object { [int]$_.ProcessId })
    foreach ($id in $ids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
    $script:app.WaitForExit()
    $script:app = $null
    Start-Sleep -Seconds 2
    Remove-Item $script:appData -Recurse -Force -ErrorAction SilentlyContinue
}

$script:app = $null
