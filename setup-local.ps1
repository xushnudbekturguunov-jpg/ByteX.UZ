$ErrorActionPreference = 'Stop'
$envPath = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path -LiteralPath $envPath)) {
  $bytes = New-Object Byte[] 24
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  $password = [Convert]::ToBase64String($bytes).TrimEnd([char[]]@('=')).Replace('+', '-').Replace('/', '_')
  $text = 'ADMIN_PASSWORD=' + $password + [Environment]::NewLine
  $encoding = [System.Text.UTF8Encoding]::new($false)
  [System.IO.File]::WriteAllText($envPath, $text, $encoding)
  Write-Host ''
  Write-Host 'Your local admin password is:'
  Write-Host $password
  Write-Host 'Save this password. It is stored in the ignored .env file.'
}