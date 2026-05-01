param(
  [string]$ContainerName = "ptijs_mysql",
  [string]$Database = "ptijs",
  [string]$Username = "ptijs_user",
  [string]$Password = "ptijs_pass",
  [string]$OutputDir = ".\backups"
)

$ErrorActionPreference = "Stop"

$resolvedOutputDir = Resolve-Path -LiteralPath $OutputDir -ErrorAction SilentlyContinue
if (-not $resolvedOutputDir) {
  New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
  $resolvedOutputDir = Resolve-Path -LiteralPath $OutputDir
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outputPath = Join-Path $resolvedOutputDir "ptijs-$timestamp.sql"

Write-Host "Creating MySQL backup at $outputPath"

$dump = docker exec $ContainerName mysqldump --single-transaction --quick --lock-tables=false "-u$Username" "-p$Password" $Database
if ($LASTEXITCODE -ne 0) {
  throw "mysqldump failed with exit code $LASTEXITCODE"
}

[System.IO.File]::WriteAllText($outputPath, ($dump -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
Write-Host "Backup completed: $outputPath"
