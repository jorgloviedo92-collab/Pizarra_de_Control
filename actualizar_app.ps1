# Antes de subir cambios de la pizarra (index.html) a GitHub, ejecuta este script:
# cambia la versión de la caché para que los celulares descarguen la nueva versión.
# Uso (en PowerShell, dentro de esta carpeta):   .\actualizar_app.ps1
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $MyInvocation.MyCommand.Path
$sw = Join-Path $raiz 'sw.js'
$texto = Get-Content -Raw -Encoding UTF8 $sw
$nueva = "flota-isa-" + (Get-Date -Format 'yyyyMMddHHmm')
$texto = $texto -replace "var CACHE = '[^']*';", "var CACHE = '$nueva';"
[System.IO.File]::WriteAllText($sw, $texto, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Listo: caché $nueva. Ahora sube los cambios a GitHub (git add . ; git commit ; git push)."
