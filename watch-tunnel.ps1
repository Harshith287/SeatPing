# Run after verifying the Cloud host fingerprint on the first manual SSH connection.
param([Parameter(Mandatory)][ValidatePattern('^ccarenv_[a-zA-Z0-9_-]+$')][string]$EnvironmentId)
$ErrorActionPreference = 'Stop'
$cli = Get-Command codex.exe -ErrorAction SilentlyContinue
if (!$cli) {
    $package = Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
    $cli = Get-Item (Join-Path $package.InstallLocation 'app/resources/codex.exe')
    $env:Path = "$($cli.DirectoryName);$env:Path"
}
$delay = 2
while ($true) {
    $start = Get-Date
    ssh.exe -N -o BatchMode=yes -o StrictHostKeyChecking=yes -o ExitOnForwardFailure=yes -o ConnectTimeout=15 -o ServerAliveInterval=15 -o ServerAliveCountMax=2 -o 'ProxyCommand=codex.exe tcp-tunnel --environment-id %n' -L 127.0.0.1:8796:127.0.0.1:8796 "agent@$EnvironmentId"
    if (((Get-Date) - $start).TotalSeconds -gt 60) { $delay = 2 }
    Write-Warning "Tunnel closed. Retrying in $delay seconds. Press Ctrl+C to stop."
    Start-Sleep -Seconds $delay
    $delay = [Math]::Min(30, 2 * $delay)
}
