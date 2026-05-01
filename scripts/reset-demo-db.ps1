$ErrorActionPreference = "Stop"

Write-Host "Resetting PTIJS MySQL volume so demo attendance analytics seed can re-run..." -ForegroundColor Yellow

docker compose down -v
if ($LASTEXITCODE -ne 0) {
  throw "Failed to stop docker compose services."
}

Write-Host "Starting PTIJS stack again..." -ForegroundColor Yellow

docker compose up --build
if ($LASTEXITCODE -ne 0) {
  throw "Failed to start docker compose services."
}
