# Copia la pizarra (Index.html) a la carpeta docs/ que publica GitHub Pages
# y cambia la versión de la caché para que los celulares descarguen la nueva.
# Uso (en PowerShell, dentro de esta carpeta):   .\actualizar_app.ps1
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $MyInvocation.MyCommand.Path
Copy-Item -Path (Join-Path $raiz 'Index.html') -Destination (Join-Path $raiz 'docs\index.html') -Force
$sw = Join-Path $raiz 'docs\sw.js'
$texto = Get-Content -Raw -Encoding UTF8 $sw
$nueva = "flota-isa-" + (Get-Date -Format 'yyyyMMddHHmm')
$texto = $texto -replace "var CACHE = '[^']*';", "var CACHE = '$nueva';"
[System.IO.File]::WriteAllText($sw, $texto, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Listo: docs\index.html actualizado (caché $nueva). Ahora sube los cambios a GitHub."
