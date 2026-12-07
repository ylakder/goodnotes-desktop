$ErrorActionPreference = 'Stop'
$repoUrl = 'https://github.com/ylakder/goodnotes-desktop.git'

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw 'Git is not installed or is not available in PATH.'
}

$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'package.json'))) {
  throw 'Run this script from the Goodnotes project root (the folder containing package.json).'
}

$package = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
if ($package.name -ne 'goodnotes') { throw 'This does not look like the Goodnotes project.' }

Write-Host 'Installing dependencies and refreshing package-lock.json...'
npm install
if ($LASTEXITCODE -ne 0) { throw 'npm install failed. Fix the reported error before publishing.' }

if (-not (Test-Path (Join-Path $root '.git'))) {
  git init
  if ($LASTEXITCODE -ne 0) { throw 'git init failed.' }
}

git branch -M main
$remotes = git remote
if ($remotes -contains 'origin') {
  $current = git remote get-url origin
  if ($current -ne $repoUrl) {
    throw "The existing origin is $current, not $repoUrl. Review it manually; the script will not overwrite it."
  }
} else {
  git remote add origin $repoUrl
}

git add -A
git status --short
Write-Host ''
Write-Host 'Review the staged file list above. .gitignore excludes dependencies, builds, and local data.'
$answer = Read-Host 'Type PUBLISH to commit and push this source to the public GitHub repository'
if ($answer -cne 'PUBLISH') { Write-Host 'Cancelled. No commit or push was performed.'; exit 0 }

git commit -m 'Prepare Goodnotes 1.0.0 Windows release'
if ($LASTEXITCODE -ne 0) { throw 'git commit failed. Check whether there is anything staged and configure your Git identity if needed.' }
git push -u origin main
if ($LASTEXITCODE -ne 0) { throw 'git push failed. Check GitHub authentication and repository permissions.' }

Write-Host 'Source successfully pushed to https://github.com/ylakder/goodnotes-desktop'
Write-Host 'Next: create and push tag v1.0.0 to trigger the Windows installer workflow.'
