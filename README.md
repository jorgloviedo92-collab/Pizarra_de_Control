# Pizarra de Control de Flota · Ingenio San Antonio

Pizarra para el seguimiento de los equipos agroindustriales (Maquia, Laborando, R2,
Taller RYMMA, Taller NIMAC y Llanta), con daños, reportes ISO y sincronización en
tiempo casi real con Google Sheets.

**App:** https://jorgloviedo92-collab.github.io/Pizarra_de_Control/

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La pizarra. Es la app que publica GitHub Pages y también se pega en Apps Script como archivo `Index` |
| `manifest.webmanifest`, `sw.js`, `icons/` | Hacen que la pizarra se pueda instalar como app en celular, tablet y computadora |
| `actualizar_app.ps1` | Ejecútalo antes de subir cambios para que los dispositivos reciban la versión nueva |
| `Code.gs` | Servidor de Apps Script. **No está en este repositorio** (`.gitignore`): vive solo en tu computadora y en Apps Script |

## 1. Preparar Apps Script (una sola vez)

1. En `Code.gs` (en Apps Script) escribe una CLAVE de 20 caracteres o más:
   `var CLAVE = 'tu-clave-larga-y-secreta';` y deja `var API_EXTERNA = true;`
2. Implementar → Gestionar implementaciones → ✏️ → **Nueva versión** → Implementar.
3. Copia la URL que termina en `/exec`.

## 2. GitHub Pages

Settings → Pages → **Deploy from a branch** → Branch **main**, carpeta **/ (root)** → Save.

## 3. Instalar en cada dispositivo

1. Abre el enlace de la app.
2. Pega la URL `/exec` y la CLAVE → **Conectar** (la clave queda guardada solo en ese dispositivo).
3. Instala:
   - **Android (Chrome):** Más ▾ → **📲 Instalar como app** (o menú ⋮ → *Instalar app*).
   - **iPhone / iPad (Safari):** Compartir (□↑) → **Agregar a pantalla de inicio**.
   - **Computadora (Chrome / Edge):** ícono de instalar en la barra de direcciones.

## 4. Actualizar la app

1. Edita `index.html` (y pégalo también en Apps Script si usas el enlace `/exec`).
2. `.\actualizar_app.ps1`
3. `git add .` · `git commit -m "Actualización"` · `git push`
