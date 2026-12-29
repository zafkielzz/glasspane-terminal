# Makes dist\Glasspane.zip: Glasspane.exe with Python and all it needs inside, for people without Python.
# Only files that git knows or would add go in, so the my-* themes (art of other people) stay out.
# Needs once: .venv\Scripts\pip install pyinstaller
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$src = Join-Path $env:TEMP 'glasspane-release'
$pty = Join-Path $PSScriptRoot '.venv\Lib\site-packages\winpty'  # its two helper programs are not found by pyinstaller
foreach ($old in $src, 'dist') { if (Test-Path $old) { Remove-Item $old -Recurse -Force } }
foreach ($file in git ls-files -co --exclude-standard) {
  New-Item (Split-Path (Join-Path $src $file)) -ItemType Directory -Force | Out-Null
  Copy-Item $file (Join-Path $src $file)
}
.venv\Scripts\pyinstaller --noconfirm --log-level WARN --windowed --name Glasspane --icon "$src\web\terminal.ico" `
  --add-data "$src\web;web" --add-binary "$pty\OpenConsole.exe;winpty" `
  --add-binary "$pty\winpty-agent.exe;winpty" --distpath dist --workpath "$src\build" --specpath $src "$src\webterm.py"
if ($LASTEXITCODE) { throw 'pyinstaller failed' }
Copy-Item "$src\shell-integration.ps1", "$src\LICENSE", "$src\README.md" dist\Glasspane
# the licenses of what is inside travel with it
foreach ($info in Get-ChildItem .venv\Lib\site-packages -Directory -Filter *.dist-info) {
  $texts = Get-ChildItem $info.FullName -Recurse -File | Where-Object Name -match '^(LICEN[SC]E|COPYING|NOTICE)'
  if ($texts) { Copy-Item $texts.FullName (New-Item "dist\Glasspane\licenses\$($info.Name -replace '\.dist-info$')" -ItemType Directory -Force) }
}
Copy-Item (Join-Path (& .venv\Scripts\python -c "import sys; print(sys.base_prefix)") LICENSE.txt) dist\Glasspane\licenses\Python.txt
Compress-Archive dist\Glasspane dist\Glasspane.zip
"dist\Glasspane.zip: $([Math]::Round((Get-Item dist\Glasspane.zip).Length / 1MB)) MB"
