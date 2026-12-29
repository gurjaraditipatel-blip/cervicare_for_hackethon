# Secure Local Setup for CerviCare AI (PostgreSQL 18 on port 5433 + backend/.env)
# Run in an Administrator PowerShell window from D:\CerviCare_Submission:
#   powershell -ExecutionPolicy Bypass -File .\backend\setup_postgres_and_env.ps1

$ErrorActionPreference = "Stop"

$PgBin = "D:\Softwares\PostgreSQL\18\bin"
$PgData = "D:\Softwares\PostgreSQL\18\data"
$PgConf = Join-Path $PgData "postgresql.conf"
$EnvPath = Join-Path $PSScriptRoot ".env"
$DumpPath = Join-Path (Split-Path $PSScriptRoot -Parent) "cervicare_backup.dump"
$ServiceName = "postgresql-x64-18"

Write-Host "=== CerviCare AI Local Database & Environment Setup ===" -ForegroundColor Cyan

# 1. Configure PostgreSQL port 5433 if needed
if (Test-Path $PgConf) {
    $confText = Get-Content $PgConf -Raw
    if ($confText -match '(?m)^#?\s*port\s*=\s*5432\b') {
        $backupConf = "$PgConf.bak"
        if (-not (Test-Path $backupConf)) {
            Copy-Item $PgConf $backupConf
        }
        $confText = $confText -replace '(?m)^#?\s*port\s*=\s*5432\b', 'port = 5433'
        Set-Content -Path $PgConf -Value $confText -NoNewline
        Write-Host "Updated postgresql.conf port from 5432 to 5433 (backup saved)." -ForegroundColor Green
    }
}

# 2. Start PostgreSQL service
$svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($null -eq $svc) {
    throw "Service $ServiceName not found."
}
if ($svc.Status -ne "Running") {
    Write-Host "Starting $ServiceName..." -ForegroundColor Yellow
    Start-Service -Name $ServiceName
    Start-Sleep -Seconds 2
}
Write-Host "PostgreSQL service status: $((Get-Service $ServiceName).Status)" -ForegroundColor Green

# 3. Prompt securely for postgres password (never echoed)
$secPass = Read-Host "Enter PostgreSQL password for user 'postgres'" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPass)
try {
    $plainPass = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if ([string]::IsNullOrWhiteSpace($plainPass)) {
    throw "Database password cannot be empty."
}

$env:PGPASSWORD = $plainPass
try {
    # 4. Verify PostgreSQL connection & check cervicare_db
    $psql = Join-Path $PgBin "psql.exe"
    $pgRestore = Join-Path $PgBin "pg_restore.exe"

    $dbExistsRaw = & $psql -h localhost -p 5433 -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='cervicare_db'"
    if ($LASTEXITCODE -ne 0) {
        throw "Could not authenticate to PostgreSQL on localhost:5433. Check your password."
    }
    $dbExists = ($dbExistsRaw | Out-String).Trim()

    if ($dbExists -ne "1") {
        Write-Host "Creating database cervicare_db..." -ForegroundColor Yellow
        & $psql -h localhost -p 5433 -U postgres -c "CREATE DATABASE cervicare_db;"
        if ($LASTEXITCODE -ne 0) { throw "Failed to create cervicare_db." }

        if (Test-Path $DumpPath) {
            Write-Host "Restoring cervicare_backup.dump into cervicare_db..." -ForegroundColor Yellow
            & $pgRestore -h localhost -p 5433 -U postgres -d cervicare_db --no-owner --no-privileges $DumpPath
            Write-Host "Backup restored into cervicare_db." -ForegroundColor Green
        }
    } else {
        $tableCountRaw = & $psql -h localhost -p 5433 -U postgres -d cervicare_db -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public'"
        $tableCount = ($tableCountRaw | Out-String).Trim()
        Write-Host "Database cervicare_db already exists ($tableCount public tables) — preserving existing data." -ForegroundColor Green
        if ([int]$tableCount -eq 0 -and (Test-Path $DumpPath)) {
            Write-Host "cervicare_db is empty; restoring cervicare_backup.dump..." -ForegroundColor Yellow
            & $pgRestore -h localhost -p 5433 -U postgres -d cervicare_db --no-owner --no-privileges $DumpPath
            Write-Host "Backup restored into cervicare_db." -ForegroundColor Green
        }
    }
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}

# 5. Generate CSPRNG JWT_SECRET and write backend/.env safely
$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$jwtSecret = [Convert]::ToBase64String($bytes) -replace '\+', '-' -replace '/', '_' -replace '=', ''

$envContent = @"
DB_HOST=localhost
DB_PORT=5433
DB_NAME=cervicare_db
DB_USER=postgres
DB_PASSWORD=$plainPass

JWT_SECRET=$jwtSecret
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60

CORS_ORIGINS=http://localhost:8081,http://127.0.0.1:8081,http://192.168.3.13:8081,http://localhost:19006
"@

[System.IO.File]::WriteAllText($EnvPath, $envContent, (New-Object System.Text.UTF8Encoding $false))
$plainPass = $null
Write-Host "Created $EnvPath securely." -ForegroundColor Green
Write-Host "Next: Run migrations & start backend with backend\venv\Scripts\python.exe" -ForegroundColor Cyan
