<#
.SYNOPSIS
  Creates a fresh starter kit for a new platform application.

.DESCRIPTION
  Copies the kit's SDK, dev host, dev shell, database and tools into -Out, then renders
  templates/app-skeleton into it: a one-table application in the platform's shape (provisioner,
  schema context, repository, controller, page, service, types) and its app.manifest.json.
  Hand the resulting folder to a developer; integrate it later with tools/integrate.ps1.

.EXAMPLE
  .\new-app.ps1 -Name "Digital Log Book" -Key digital_log_book -Prefix dlb_ -Scope Project `
                -Short Dlb -Perm DLB -Out ..\..\primworth-app-digital-log-book
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [string] $Name,                       # "Digital Log Book"
  [Parameter(Mandatory = $true)] [string] $Key,                        # digital_log_book  (public.application.app_key)
  [Parameter(Mandatory = $true)] [string] $Prefix,                     # dlb_              (table prefix)
  [Parameter(Mandatory = $true)] [ValidateSet('Project', 'SubProject')] [string] $Scope,
  [Parameter(Mandatory = $true)] [string] $Short,                      # Dlb               (class prefix)
  [Parameter(Mandatory = $true)] [string] $Perm,                       # DLB               (permission code prefix, 3 letters)
  [Parameter(Mandatory = $true)] [string] $Out
)

$ErrorActionPreference = 'Stop'
$kit = Resolve-Path (Join-Path $PSScriptRoot '..')

if ($Prefix -notmatch '^[a-z][a-z0-9]*_$') { throw "Prefix must be lowercase and end with '_', e.g. dlb_" }
if ($Perm -notmatch '^[A-Z]{3}$') { throw "Perm must be three uppercase letters, e.g. DLB (codes become DLBL, DLBM, ...)" }
if ($Short -notmatch '^[A-Z][A-Za-z0-9]*$') { throw "Short must be PascalCase, e.g. Dlb" }

$pascal = ($Name -replace '[^A-Za-z0-9 ]', '' -split ' ' | Where-Object { $_ } | ForEach-Object { $_.Substring(0,1).ToUpper() + $_.Substring(1) }) -join ''
$camel  = $pascal.Substring(0,1).ToLower() + $pascal.Substring(1)
$shortCamel = $Short.Substring(0,1).ToLower() + $Short.Substring(1)
$kebab  = (($Name -replace '[^A-Za-z0-9 ]', '').ToLower() -split ' ' | Where-Object { $_ }) -join '-'

$tokens = @(
  @('__Pascal__', $pascal), @('__camel__', $camel), @('__Short__', $Short), @('__short__', $shortCamel),
  @('__kebab__', $kebab), @('__key__', $Key), @('__prefix__', $Prefix), @('__Name__', $Name),
  @('__PERM__', $Perm), @('__Scope__', $Scope)
)

function Render([string] $text) { foreach ($t in $tokens) { $text = $text.Replace($t[0], $t[1]) }; return $text }

$out = New-Item -ItemType Directory -Force -Path $Out | Select-Object -ExpandProperty FullName
Write-Host "Creating '$Name' kit at $out"

# -- 1. the reusable parts of the kit --------------------------------------------------------
foreach ($rel in @('backend\Platform.Sdk', 'backend\Platform.DevHost', 'db', 'tools', 'templates', 'README.md', 'CHECKLIST.md', '.gitignore')) {
  $src = Join-Path $kit $rel; $dst = Join-Path $out $rel
  if (Test-Path $src -PathType Container) {
    New-Item -ItemType Directory -Force -Path $dst | Out-Null
    Get-ChildItem $src -Recurse -Force | Where-Object { $_.FullName -notmatch '\\(bin|obj)(\\|$)' } | ForEach-Object {
      $target = Join-Path $dst $_.FullName.Substring($src.Length).TrimStart('\')
      if ($_.PSIsContainer) { New-Item -ItemType Directory -Force -Path $target | Out-Null } else { Copy-Item $_.FullName $target -Force }
    }
  } else { Copy-Item $src $dst -Force }
}
# the shell, without the current app's files and without node_modules
$feSrc = Join-Path $kit 'frontend'; $feDst = Join-Path $out 'frontend'
# services/ and types/ hold both the platform's shared modules (kept) and the current app's own
# files (dropped); pages/ holds only app files.
$sharedFe = @('src\services\All_Api_services.ts', 'src\services\apiActivity.ts', 'src\types\system.ts')
Get-ChildItem $feSrc -Recurse -Force | Where-Object {
  $rel = $_.FullName.Substring($feSrc.Length).TrimStart('\')
  $_.FullName -notmatch '\\(node_modules|dist)(\\|$)' -and (
    $rel -notmatch '^src\\(pages|services|types)\\' -or
    $sharedFe -contains $rel -or
    ($_.PSIsContainer -and $rel -notmatch '^src\\pages\\')
  )
} | ForEach-Object {
  $target = Join-Path $feDst $_.FullName.Substring($feSrc.Length).TrimStart('\')
  if ($_.PSIsContainer) { New-Item -ItemType Directory -Force -Path $target | Out-Null } else { New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null; Copy-Item $_.FullName $target -Force }
}

# the dev host references exactly one app project: this one
$hostProj = Join-Path $out 'backend\Platform.DevHost\Platform.DevHost.csproj'
$hostXml = Get-Content -Raw -Encoding UTF8 $hostProj
$hostXml = [regex]::Replace($hostXml, '<ProjectReference Include="\.\.\\Apps\.[^"]+" />', "<ProjectReference Include=`"..\Apps.$pascal\Apps.$pascal.csproj`" />")
Set-Content -Encoding UTF8 -Path $hostProj -Value $hostXml -NoNewline

# -- 2. render the skeleton application ------------------------------------------------------
$skel = Join-Path $kit 'templates\app-skeleton'
Get-ChildItem $skel -Recurse -File | ForEach-Object {
  $rel = $_.FullName.Substring($skel.Length).TrimStart('\')
  $target = Join-Path $out (Render $rel)
  New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
  Set-Content -Encoding UTF8 -Path $target -Value (Render (Get-Content -Raw -Encoding UTF8 $_.FullName)) -NoNewline
  Write-Host "  $((Render $rel))"
}

# -- 3. solution -----------------------------------------------------------------------------
Push-Location (Join-Path $out 'backend')
try {
  dotnet new sln -n PrimworthApp --force -o . | Out-Null
  dotnet sln PrimworthApp.sln add "Platform.Sdk\Platform.Sdk.csproj" "Apps.$pascal\Apps.$pascal.csproj" "Platform.DevHost\Platform.DevHost.csproj" | Out-Null
} finally { Pop-Location }

Write-Host ""
Write-Host "Done. Next:"
Write-Host "  cd `"$out`""
Write-Host "  docker compose -f db/docker-compose.yml up -d"
Write-Host "  dotnet run --project backend/Platform.DevHost -- --environment Development"
Write-Host "  cd frontend; npm install; npm run dev"
Write-Host ""
Write-Host "Register '$Name' in the platform's application list (public.application, app_key '$Key') before integrating."
