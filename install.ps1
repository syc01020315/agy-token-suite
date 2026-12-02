[CmdletBinding()]
param(
  [Parameter(Position = 0, ValueFromRemainingArguments = $true)]
  [string[]]$Plugins
)

$ErrorActionPreference = 'Stop'
$AllPlugins = @('agy-rtk', 'agy-codemap', 'agy-handoff', 'agy-terse')
$Selected = if ($Plugins -and $Plugins.Count -gt 0) { $Plugins } else { $AllPlugins }
$DestRoot = Join-Path $env:USERPROFILE '.gemini\config\plugins'

New-Item -ItemType Directory -Force -Path $DestRoot | Out-Null

foreach ($name in $Selected) {
  if ($AllPlugins -notcontains $name) {
    throw "Unknown plugin '$name'. Valid choices: $($AllPlugins -join ', ')"
  }
  $src = Join-Path $PSScriptRoot $name
  $dst = Join-Path $DestRoot $name
  if (Test-Path $dst) {
    Remove-Item -Recurse -Force $dst
  }
  Copy-Item -Recurse -Force $src $dst
  Write-Host "[installed] $name -> $dst" -ForegroundColor Green
}

Write-Host "`nDone! Enable the installed plugin(s) in Antigravity Customizations."
