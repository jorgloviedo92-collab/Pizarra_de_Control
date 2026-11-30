# Pizarra de Control de Flota · Ingenio San Antonio

Pizarra para el seguimiento de los equipos agroindustriales (Maquia, Laborando, R2,
Taller RYMMA, Taller NIMAC y Llanta), con daños, reportes ISO y sincronización en
tiempo casi real con Google Sheets.

| Archivo | Para qué sirve |
|---|---|
| `Code.gs` | Servidor en Google Apps Script (base de datos en Google Sheets) |
| `Index.html` | La pizarra (se pega también en Apps Script como archivo `Index`) |
| `docs/` | La **app instalable (PWA)** que publica GitHub Pages |
| `actualizar_app.ps1` | Copia `Index.html` a `docs/` antes de subir cambios |

## 1. Preparar Apps Script (una sola vez)

1. En `Code.gs` (en Apps Script, **no en GitHub**) escribe una CLAVE de 20 caracteres o más:
   `var CLAVE = 'tu-clave-larga-y-secreta';`
2. Deja `var API_EXTERNA = true;`
3. Implementar → Gestionar implementaciones → ✏️ → **Nueva versión** → Implementar.
4. Copia la URL que termina en `/exec`.

> ⚠️ **Nunca subas a GitHub el `Code.gs` con la CLAVE escrita.** En este repositorio
> `Code.gs` debe quedar con `var CLAVE = '';`. La clave real solo vive en Apps Script.

## 2. Publicar la app en GitHub Pages

1. Crea un repositorio en GitHub (por ejemplo `flota-isa`) y sube **todo el contenido de esta carpeta**.
2. En el repositorio: **Settings → Pages → Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: **main** · Carpeta: **/docs** → **Save**
3. En 1–2 minutos aparece el enlace: `https://TU-USUARIO.github.io/flota-isa/`

En la cuenta gratuita de GitHub, Pages funciona con repositorios **públicos**: el código se
puede ver, pero sin la CLAVE nadie puede leer ni cambiar los datos de la hoja.

## 3. Instalar en cada celular, tablet o computadora

1. Abre el enlace de GitHub Pages.
2. La app pide conectarse: pega la URL `/exec` y la CLAVE → **Conectar**.
3. Instala:
   - **Android (Chrome):** Más ▾ → **📲 Instalar como app** (o menú ⋮ → *Instalar app*).
   - **iPhone / iPad (Safari):** botón Compartir (□↑) → **Agregar a pantalla de inicio**.
   - **Computadora (Chrome / Edge):** ícono de instalar en la barra de direcciones.

La CLAVE queda guardada solo en ese dispositivo.

## 4. Actualizar la app después de un cambio

1. Edita `Index.html` (y pégalo también en Apps Script si usas el enlace `/exec`).
2. En PowerShell, dentro de esta carpeta: `.\actualizar_app.ps1`
3. Sube los cambios a GitHub. Los dispositivos reciben la versión nueva al abrir la app con internet.
