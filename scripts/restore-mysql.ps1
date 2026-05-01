param(
  [Parameter(Mandatory = $true)]
  [string]$InputPath,
  [string]$ContainerName = "ptijs_mysql",
  [string]$Database = "ptijs",
  [string]$Username = "ptijs_user",
  [string]$Password = "ptijs_pass"
)

$ErrorActionPreference = "Stop"

$resolvedInputPath = Resolve-Path -LiteralPath $InputPath -ErrorAction Stop
Write-Host "Restoring MySQL backup from $resolvedInputPath"

Get-Content -LiteralPath $resolvedInputPath -Raw | docker exec -i $ContainerName mysql "-u$Username" "-p$Password" $Database
if ($LASTEXITCODE -ne 0) {
  throw "mysql restore failed with exit code $LASTEXITCODE"
}

Write-Host "Restore completed from $resolvedInputPath"
