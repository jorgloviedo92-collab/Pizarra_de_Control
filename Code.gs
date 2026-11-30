/**
 * =====================================================================
 *  PIZARRA DE CONTROL DE FLOTA — PROYECTO COMPLETO EN APPS SCRIPT
 *
 *  Este proyecto tiene 2 archivos:
 *   - Code.gs ....... (este) servidor: base de datos en la hoja de cálculo
 *   - Index.html .... la pizarra que se abre desde el enlace de la aplicación web
 *
 *  Guarda en la hoja de cálculo:
 *   - Equipos ............ estado actual de cada equipo
 *   - Movimientos ........ cada traslado, registro, falla y reparación
 *   - Daños .............. cada falla reportada (mecánica, ponchado...) con horas perdidas
 *   - Tiempos perdidos ... cada estadía en R2 / Taller RYMMA / Taller NIMAC / Llanta con sus horas
 *   - Resumen ............ totales por equipo (fallas, horas perdidas)
 *
 *  INSTALACIÓN (una sola vez):
 *   1. En la hoja: Extensiones → Apps Script.
 *   2. Code.gs: borra lo que haya y pega este código.
 *   3. Botón "+" junto a Archivos → HTML → nómbralo  Index  (sin .html)
 *      y pega todo el contenido de Index.html.
 *   4. Guarda (💾). Elige la función "configurarHojas" → Ejecutar → acepta permisos.
 *   5. Implementar → Nueva implementación → ⚙ Aplicación web
 *        Ejecutar como: Yo   |   Quién tiene acceso: (ver nota abajo)
 *      Copia la URL que termina en /exec: ese es el enlace de la pizarra.
 *
 *  ACCESO: "Cualquier usuario con una cuenta de Google" pide iniciar sesión;
 *          "Cualquier usuario" abre sin iniciar sesión (cuida el enlace).
 *
 *  PARA MODIFICAR EL PROYECTO: edita Code.gs o Index.html, guarda y luego
 *  Implementar → Gestionar implementaciones → ✏️ Editar → Versión: Nueva versión
 *  → Implementar. El enlace /exec NO cambia.
 *  (Para probar cambios antes de publicarlos: Implementar → Probar implementaciones,
 *   enlace /dev, solo lo ven los editores del proyecto.)
 * =====================================================================
 */

/**
 * SEGURIDAD — LEE ESTO ANTES DE PUBLICAR
 *
 * CLAVE: contraseña de la API externa por URL (la usa la pizarra cuando se abre FUERA del
 *   enlace de Apps Script, p. ej. desde un archivo, y cualquier otra herramienta que llame al
 *   /exec). Vacía o con menos de 12 caracteres = la API por URL queda CERRADA (nadie puede leer
 *   ni cambiar datos por URL). Para usarla, escribe una clave larga (20+ caracteres) y la misma
 *   en "Conectar Google Sheets" de la pizarra. No afecta a la pizarra abierta desde el enlace /exec.
 *
 * API_EXTERNA: ponla en false si SOLO usas la pizarra desde el enlace /exec.
 *   Así se cierra por completo la API por URL (doGet con "action" y doPost).
 *
 * PERMITIR_INSERTAR: déjala en false salvo que pongas la pizarra dentro de otra página
 *   (p. ej. Google Sites). En false ninguna página ajena puede mostrarla en un marco.
 *
 * ACCESO de la implementación: usa "Cualquier usuario con una cuenta de Google"
 *   en lugar de "Cualquier usuario" siempre que sea posible, y no compartas el enlace
 *   fuera del personal autorizado. Quien abre la pizarra puede editar todos los equipos.
 */
var CLAVE = '';
var API_EXTERNA = true;
/** La API por URL solo funciona con una CLAVE de al menos este largo (vacía = API cerrada). */
var CLAVE_MIN = 12;
/** true solo si insertas la pizarra dentro de otra página (p. ej. Google Sites). */
var PERMITIR_INSERTAR = false;

var VERSION_API = 2;
var ZONA_HORARIA = 'America/Managua';
var PIZARRAS_MANTENIMIENTO = ['R2', 'Taller RYMMA', 'Taller NIMAC', 'Llanta'];
var PIZARRAS_VALIDAS = ['Maquia', 'Laborando', 'R2', 'Taller RYMMA', 'Taller NIMAC', 'Llanta'];
// Nombres anteriores de pizarras: los datos y eventos antiguos se convierten solos
// ("Parqueo" ahora es "Maquia"; "Taller" ahora es "Taller RYMMA")
var PIZARRAS_ANTIGUAS = { 'Parqueo': 'Maquia', 'Taller': 'Taller RYMMA' };
var TIPOS_FALLA = ['Falla mecánica', 'Ponchado / llanta', 'Falla eléctrica', 'Falla hidráulica',
                   'Golpe / carrocería', 'Otra falla'];
// Severidad de un daño. "Mayor" (versiones anteriores) equivale a "Alta"
var SEVERIDADES = ['Leve', 'Media', 'Alta'];
var EVENTOS_VALIDOS = ['create', 'update', 'move', 'damage', 'damage-edit', 'damage-add', 'damage-cancel',
                       'repaired', 'delete'];

/** Límites para que un envío manipulado no llene la hoja ni agote el tiempo de ejecución. */
var LIMITES = {
  eventosPorEnvio: 100,
  equiposPorCarga: 2000,
  cuerpoMax: 2000000,      // caracteres del cuerpo de doPost
  codigo: 3, tipo: 28, frente: 28, operador: 60, notas: 500, motivo: 300, id: 64,
  danos: 10                // daños adicionales por equipo (además del principal)
};

var HOJAS = {
  EQUIPOS: 'Equipos',
  MOVIMIENTOS: 'Movimientos',
  DANOS: 'Daños',
  TIEMPOS: 'Tiempos perdidos',
  RESUMEN: 'Resumen'
};

var ENCABEZADOS = {
  'Equipos': ['ID', 'Código', 'Tipo', 'Frente', 'Pizarra', 'Operador', 'Observaciones',
              'En pizarra desde', 'Última actualización', 'Con falla', 'Tipo de falla',
              'Severidad', 'Motivo del daño', 'Reportado por', 'Falla desde', 'Daños adicionales'],
  'Movimientos': ['Fecha y hora', 'Código', 'Tipo', 'Acción', 'Desde', 'Hacia', 'Detalle', 'ID evento'],
  'Daños': ['ID daño', 'Código', 'Tipo de vehículo', 'Tipo de falla', 'Severidad', 'Motivo',
            'Reportado por', 'Pizarra al reportar', 'Fecha reporte', 'Fecha reparado',
            'Horas perdidas', 'Estado'],
  'Tiempos perdidos': ['Código', 'Tipo de vehículo', 'Pizarra', 'Entrada', 'Salida', 'Horas',
                       'Falla / motivo', 'Estado']
};

/* =====================================================================
   ENLACE DE LA APLICACIÓN WEB: ABRE LA PIZARRA
   ===================================================================== */
function doGet(e) {
  var p = (e && e.parameter) || {};
  // Sin "action": se muestra la pizarra (Index.html)
  if (!p.action) {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Control de Flota')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
      .addMetaTag('mobile-web-app-capable', 'yes')
      .addMetaTag('apple-mobile-web-app-capable', 'yes')
      // Sin permiso de inserción otra página no puede mostrar la pizarra dentro de un marco (clickjacking)
      .setXFrameOptionsMode(PERMITIR_INSERTAR ? HtmlService.XFrameOptionsMode.ALLOWALL : HtmlService.XFrameOptionsMode.DEFAULT);
  }
  // Con "action": API por URL (para otras herramientas). La pizarra usa google.script.run.
  try {
    verificarApiExterna_();
    verificarClave_(p.clave);
    if (p.action === 'ping') return json_(apiPing());
    if (p.action === 'getAll') return json_(apiGetAll());
    return json_({ ok: false, error: 'Acción no reconocida' });
  } catch (err) {
    return json_({ ok: false, error: mensajeError_(err) });
  }
}

function doPost(e) {
  try {
    verificarApiExterna_();
    var crudo = (e && e.postData && e.postData.contents) || '{}';
    if (crudo.length > LIMITES.cuerpoMax) throw new Error('La solicitud es demasiado grande');
    var body = JSON.parse(crudo);
    if (!body || typeof body !== 'object') throw new Error('Solicitud no válida');
    verificarClave_(body.clave);
    if (body.action === 'version') return json_(apiVersion());
    if (body.action === 'ping') return json_(apiPing());
    if (body.action === 'getAll') return json_(apiGetAll());
    if (body.action === 'events') return json_(apiEvents(body.events));
    if (body.action === 'replaceAll') return json_(apiReplaceAll(body.equipment));
    return json_({ ok: false, error: 'Acción no reconocida' });
  } catch (err) {
    return json_({ ok: false, error: mensajeError_(err) });
  }
}

/* =====================================================================
   FUNCIONES QUE LLAMA LA PIZARRA (google.script.run)
   ===================================================================== */
function apiPing() {
  configurarHojas();
  migrarPizarras_();
  var ss = SpreadsheetApp.getActive();
  return { ok: true, version: VERSION_API, hoja: ss.getName(), sheetUrl: ss.getUrl(),
           equipos: Math.max(0, hoja_(HOJAS.EQUIPOS).getLastRow() - 1),
           claveActiva: !!CLAVE };
}

function apiGetAll() {
  configurarHojas();
  var v = versionActual_();   // se lee ANTES que los datos: si cambian mientras tanto, se vuelve a pedir
  return { ok: true, equipment: leerEquipos_(), stats: calcularEstadisticas_(),
           serverTime: new Date().toISOString(), v: v };
}

/**
 * TIEMPO REAL: cada cambio aumenta un número de versión. Los celulares y computadoras
 * preguntan solo ese número cada pocos segundos (muy rápido: no lee la hoja) y descargan
 * los equipos únicamente cuando cambió. Así un daño reportado en un equipo aparece en
 * los demás en unos 5 segundos.
 */
var CLAVE_VERSION_ = 'pizarra_version';

function apiVersion() {
  return { ok: true, v: versionActual_() };
}

function versionActual_() {
  var cache = CacheService.getScriptCache();
  var v = cache.get(CLAVE_VERSION_);
  if (!v) {
    v = PropertiesService.getScriptProperties().getProperty(CLAVE_VERSION_) || '0';
    cache.put(CLAVE_VERSION_, v, 21600);
  }
  return v;
}

function marcarCambio_() {
  var v = String(Date.now());
  PropertiesService.getScriptProperties().setProperty(CLAVE_VERSION_, v);
  CacheService.getScriptCache().put(CLAVE_VERSION_, v, 21600);
  return v;
}

function apiEvents(eventos) {
  if (!Array.isArray(eventos)) throw new Error('Formato de eventos no válido');
  if (eventos.length > LIMITES.eventosPorEnvio) throw new Error('Demasiados eventos en un solo envío');
  return conBloqueo_(function () {
    var procesados = procesarEventos_(eventos);
    SpreadsheetApp.flush();
    if (procesados.length) marcarCambio_();
    return { ok: true, processed: procesados };
  });
}

function apiReplaceAll(lista) {
  if (!Array.isArray(lista)) throw new Error('Formato de equipos no válido');
  if (lista.length > LIMITES.equiposPorCarga) throw new Error('Demasiados equipos en una sola carga');
  return conBloqueo_(function () {
    var n = subirTodos_(lista);
    SpreadsheetApp.flush();
    marcarCambio_();
    return { ok: true, count: n };
  });
}

/** Evita que dos celulares escriban en la hoja al mismo tiempo. */
function conBloqueo_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    configurarHojas();
    return fn();
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* =====================================================================
   ESTRUCTURA DE LA HOJA
   ===================================================================== */
/** Crea las pestañas y encabezados que falten. No borra datos existentes. */
function configurarHojas() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(ENCABEZADOS).forEach(function (nombre) {
    var sh = ss.getSheetByName(nombre);
    if (!sh) sh = ss.insertSheet(nombre);
    if (sh.getLastRow() === 0) {
      var enc = ENCABEZADOS[nombre];
      sh.getRange(1, 1, 1, enc.length).setValues([enc])
        .setFontWeight('bold').setBackground('#166534').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    }
  });
  if (!ss.getSheetByName(HOJAS.RESUMEN)) crearResumen_(ss);
  migrarEncabezados_(ss);
}

/** Hojas creadas con versiones anteriores: agrega la columna de daños adicionales y las horas de NIMAC. */
function migrarEncabezados_(ss) {
  var estilo = function (celda) { celda.setFontWeight('bold').setBackground('#166534').setFontColor('#ffffff'); };
  var eq = ss.getSheetByName(HOJAS.EQUIPOS);
  if (eq && !eq.getRange(1, 16).getValue()) {
    estilo(eq.getRange(1, 16).setValue('Daños adicionales'));
  }
  var rs = ss.getSheetByName(HOJAS.RESUMEN);
  if (rs && !rs.getRange(1, 11).getValue()) {
    estilo(rs.getRange(1, 11).setValue('Horas en Taller NIMAC'));
    rs.getRange(2, 11).setFormula(FORMULA_HORAS_NIMAC_);
    rs.getRange(2, 10).setFormula('=ARRAYFORMULA(IF(A2:A="","",G2:G+H2:H+I2:I+K2:K))');
  }
  // "Horas en Taller" pasa a "Horas en Taller RYMMA" (suma estadías antiguas y nuevas)
  if (rs && rs.getRange(1, 8).getValue() === 'Horas en Taller') {
    estilo(rs.getRange(1, 8).setValue('Horas en Taller RYMMA'));
    rs.getRange(2, 8).setFormula(FORMULA_HORAS_RYMMA_);
  }
}

var FORMULA_HORAS_RYMMA_ = "=ARRAYFORMULA(IF(A2:A=\"\",\"\",ROUND(SUMIFS('Tiempos perdidos'!F2:F,'Tiempos perdidos'!A2:A,A2:A,'Tiempos perdidos'!C2:C,\"Taller RYMMA\")+SUMIFS('Tiempos perdidos'!F2:F,'Tiempos perdidos'!A2:A,A2:A,'Tiempos perdidos'!C2:C,\"Taller\"),1)))";
var FORMULA_HORAS_NIMAC_ = "=ARRAYFORMULA(IF(A2:A=\"\",\"\",ROUND(SUMIFS('Tiempos perdidos'!F2:F,'Tiempos perdidos'!A2:A,A2:A,'Tiempos perdidos'!C2:C,\"Taller NIMAC\"),1)))";

/** Una sola vez: las filas de Equipos que dicen "Parqueo" pasan a "Maquia". */
function migrarPizarras_() {
  var sh = hoja_(HOJAS.EQUIPOS);
  var last = sh.getLastRow();
  if (last < 2) return;
  var rango = sh.getRange(2, 5, last - 1, 1);
  var vals = rango.getValues();
  var cambio = false;
  vals.forEach(function (r) {
    var n = pizarraNorm_(r[0]);
    if (n !== r[0]) { r[0] = n; cambio = true; }
  });
  if (cambio) rango.setValues(vals);
}

function crearResumen_(ss) {
  var sh = ss.insertSheet(HOJAS.RESUMEN);
  var enc = ['Código', 'Tipo', 'Pizarra actual', 'Con falla ahora', 'N° de fallas',
             'Horas perdidas por fallas', 'Horas en R2', 'Horas en Taller RYMMA', 'Horas en Llanta',
             'Horas totales en mantenimiento', 'Horas en Taller NIMAC'];
  sh.getRange(1, 1, 1, enc.length).setValues([enc])
    .setFontWeight('bold').setBackground('#166534').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  var f = [
    "=SORT(FILTER(Equipos!B2:B, Equipos!B2:B<>\"\"))",
    "=ARRAYFORMULA(IF(A2:A=\"\",\"\",IFERROR(VLOOKUP(A2:A,{Equipos!B2:B,Equipos!C2:C},2,FALSE),\"\")))",
    "=ARRAYFORMULA(IF(A2:A=\"\",\"\",IFERROR(VLOOKUP(A2:A,{Equipos!B2:B,Equipos!E2:E},2,FALSE),\"\")))",
    "=ARRAYFORMULA(IF(A2:A=\"\",\"\",IFERROR(VLOOKUP(A2:A,{Equipos!B2:B,Equipos!J2:J},2,FALSE),\"\")))",
    "=ARRAYFORMULA(IF(A2:A=\"\",\"\",COUNTIF('Daños'!B2:B,A2:A)))",
    "=ARRAYFORMULA(IF(A2:A=\"\",\"\",ROUND(SUMIF('Daños'!B2:B,A2:A,'Daños'!K2:K),1)))",
    "=ARRAYFORMULA(IF(A2:A=\"\",\"\",ROUND(SUMIFS('Tiempos perdidos'!F2:F,'Tiempos perdidos'!A2:A,A2:A,'Tiempos perdidos'!C2:C,\"R2\"),1)))",
    FORMULA_HORAS_RYMMA_,
    "=ARRAYFORMULA(IF(A2:A=\"\",\"\",ROUND(SUMIFS('Tiempos perdidos'!F2:F,'Tiempos perdidos'!A2:A,A2:A,'Tiempos perdidos'!C2:C,\"Llanta\"),1)))",
    "=ARRAYFORMULA(IF(A2:A=\"\",\"\",G2:G+H2:H+I2:I+K2:K))",
    FORMULA_HORAS_NIMAC_
  ];
  for (var i = 0; i < f.length; i++) sh.getRange(2, i + 1).setFormula(f[i]);
  // Recalcular las horas de fallas y estadías abiertas cada hora
  try { ss.setRecalculationInterval(SpreadsheetApp.RecalculationInterval.HOUR); } catch (x) {}
}

/* =====================================================================
   PROCESAMIENTO DE EVENTOS ENVIADOS POR LA PIZARRA
   ===================================================================== */
function procesarEventos_(eventos) {
  var hojaMov = hoja_(HOJAS.MOVIMIENTOS);
  var vistos = Object.create(null);
  if (hojaMov.getLastRow() > 1) {
    hojaMov.getRange(2, 8, hojaMov.getLastRow() - 1, 1).getValues()
      .forEach(function (r) { if (r[0]) vistos[r[0]] = true; });
  }

  var procesados = [];
  eventos.forEach(function (ev) {
    if (!ev || typeof ev !== 'object' || !/^[A-Za-z0-9._-]{1,64}$/.test(String(ev.id || ''))) return;
    ev.id = String(ev.id);
    if (vistos[ev.id]) { procesados.push(ev.id); return; } // reenvío: ya estaba guardado

    // Evento no válido: se descarta (y se marca como procesado para que no se reenvíe sin fin)
    var eq = limpiarEquipo_(ev.equipment);
    if (!eq || EVENTOS_VALIDOS.indexOf(ev.kind) === -1) {
      console.warn('Evento descartado: ' + ev.id);
      procesados.push(ev.id);
      return;
    }
    ev.from = pizarraNorm_(ev.from);
    ev.to = pizarraNorm_(ev.to);
    ev.from = pizarraValida_(ev.from) ? ev.from : '';
    ev.to = pizarraValida_(ev.to) ? ev.to : '';
    var fecha = fechaEvento_(ev.ts);
    var detalle = '';

    switch (ev.kind) {
      case 'create':
        guardarEquipo_(eq);
        if (esMantenimiento_(eq.board)) abrirEstadia_(eq, eq.board, fecha);
        registrarMov_(fecha, eq, 'Registrado', '', eq.board, '', ev.id);
        break;

      case 'update':
        guardarEquipo_(eq);
        registrarMov_(fecha, eq, 'Datos editados', '', '', '', ev.id);
        break;

      case 'move':
        guardarEquipo_(eq);
        if (esMantenimiento_(ev.from)) cerrarEstadia_(eq.code, fecha);
        if (esMantenimiento_(ev.to)) abrirEstadia_(eq, ev.to, fecha);
        registrarMov_(fecha, eq, ev.undo ? 'Traslado (deshacer)' : 'Traslado', ev.from, ev.to, '', ev.id);
        break;

      case 'damage':
        guardarEquipo_(eq);
        abrirDano_(eq, fecha);
        detalle = eq.repair ? (eq.repair.kind + ' (' + eq.repair.severity + '): ' + eq.repair.reason) : '';
        registrarMov_(fecha, eq, 'Falla reportada', eq.board, '', detalle, ev.id);
        break;

      case 'damage-edit':
        guardarEquipo_(eq);
        actualizarDano_(eq);
        detalle = eq.repair ? (eq.repair.kind + ' (' + eq.repair.severity + '): ' + eq.repair.reason) : '';
        registrarMov_(fecha, eq, 'Falla actualizada', eq.board, '', detalle, ev.id);
        break;

      case 'damage-add':
        // Daño adicional (o edición de uno adicional): no reemplaza al principal
        guardarEquipo_(eq);
        var dx = limpiarDano_(ev.damage);
        var prev = limpiarPrevio_(ev.prev);
        if (dx && eq.repair) {
          agregarDanoExtra_(eq, dx, prev, fecha);
          detalle = dx.kind + ' (' + dx.severity + '): ' + dx.reason;
          registrarMov_(fecha, eq, prev ? 'Falla actualizada' : 'Falla adicional reportada', eq.board, '', detalle, ev.id);
        } else {
          registrarMov_(fecha, eq, 'Datos editados', '', '', '', ev.id);
        }
        break;

      case 'damage-cancel':
        // Se deshizo una entrada a mantenimiento: se anula la falla recién abierta
        guardarEquipo_(eq);
        anularDano_(eq.code);
        registrarMov_(fecha, eq, 'Falla anulada (deshacer)', eq.board, '', '', ev.id);
        break;

      case 'repaired':
        guardarEquipo_(eq);
        detalle = cerrarDano_(eq.code, fecha, limpiarPrevio_(ev.resolved), ev.all === true);
        registrarMov_(fecha, eq, 'Reparado', eq.board, '', detalle, ev.id);
        break;

      case 'delete':
        cerrarEstadia_(eq.code, fecha);
        borrarEquipo_(eq);
        registrarMov_(fecha, eq, 'Eliminado', eq.board, '', '', ev.id);
        break;

    }
    vistos[ev.id] = true;
    procesados.push(ev.id);
  });
  return procesados;
}

/** Sube (o actualiza) todos los equipos de la pizarra sin borrar los demás. */
function subirTodos_(lista) {
  var n = 0;
  lista.forEach(function (crudo) {
    var eq = limpiarEquipo_(crudo);
    if (!eq) return;
    var existe = buscarFila_(hoja_(HOJAS.EQUIPOS), eq.id, eq.code) > 0;
    guardarEquipo_(eq);
    if (!existe) {
      var fecha = aFecha_(eq.boardSince) || new Date();
      if (esMantenimiento_(eq.board)) abrirEstadia_(eq, eq.board, fecha);
      if (eq.repair) abrirDano_(eq, aFecha_(eq.repair.reportedAt) || fecha);
      (eq.damages || []).forEach(function (d) { escribirDano_(eq, d, aFecha_(d.reportedAt) || fecha); });
      registrarMov_(new Date(), eq, 'Carga inicial', '', eq.board, '', 'init-' + eq.code + '-' + Date.now());
    }
    n++;
  });
  return n;
}

/* =====================================================================
   HOJA "EQUIPOS"
   ===================================================================== */
function guardarEquipo_(eq) {
  if (!eq || !eq.code) return;
  var sh = hoja_(HOJAS.EQUIPOS);
  var r = eq.repair || null;
  var fila = [
    eq.id || ('eq-' + eq.code),
    eq.code,
    eq.type || '',
    eq.family || '',
    eq.board || '',
    eq.operator || '',
    eq.notes || '',
    aFecha_(eq.boardSince) || '',
    aFecha_(eq.updatedAt) || new Date(),
    r ? 'Sí' : 'No',
    r ? (r.kind || '') : '',
    r ? (r.severity || '') : '',
    r ? (r.reason || '') : '',
    r ? (r.by || '') : '',
    r ? (aFecha_(r.reportedAt) || '') : '',
    (r && eq.damages && eq.damages.length) ? JSON.stringify(eq.damages) : ''
  ];
  var n = buscarFila_(sh, eq.id, eq.code);
  if (n > 0) {
    sh.getRange(n, 1, 1, fila.length).setValues([fila]);
  } else {
    sh.appendRow(fila);
    n = sh.getLastRow();
  }
  sh.getRange(n, 10).setFontColor(r ? '#b91c1c' : '#166534').setFontWeight('bold');
}

function borrarEquipo_(eq) {
  var sh = hoja_(HOJAS.EQUIPOS);
  var n = buscarFila_(sh, eq.id, eq.code);
  if (n > 1) sh.deleteRow(n);
}

function buscarFila_(sh, id, code) {
  var last = sh.getLastRow();
  if (last < 2) return -1;
  var datos = sh.getRange(2, 1, last - 1, 2).getValues();
  var porCodigo = -1;
  for (var i = 0; i < datos.length; i++) {
    if (id && datos[i][0] === id) return i + 2;
    if (porCodigo < 0 && String(datos[i][1]).toUpperCase() === String(code || '').toUpperCase()) porCodigo = i + 2;
  }
  return porCodigo;
}

function leerEquipos_() {
  var sh = hoja_(HOJAS.EQUIPOS);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var datos = sh.getRange(2, 1, last - 1, 16).getValues();
  var lista = [];
  datos.forEach(function (f) {
    if (!f[1]) return;
    var conFalla = String(f[9]).toLowerCase().indexOf('s') === 0; // "Sí"
    lista.push({
      id: String(f[0] || ('eq-' + f[1])),
      code: String(f[1]).toUpperCase(),
      type: String(f[2] || ''),
      family: String(f[3] || ''),
      board: pizarraNorm_(String(f[4] || 'Maquia')),
      operator: String(f[5] || ''),
      notes: String(f[6] || ''),
      boardSince: aISO_(f[7]),
      updatedAt: aISO_(f[8]),
      repair: conFalla ? {
        kind: String(f[10] || 'Falla mecánica'),
        severity: severidad_(f[11]),
        reason: String(f[12] || 'Falla reportada'),
        by: String(f[13] || ''),
        reportedAt: aISO_(f[14]) || aISO_(f[8])
      } : null,
      damages: conFalla ? leerDanosExtra_(f[15]) : []
    });
  });
  return lista;
}

/** Daños adicionales guardados como texto JSON en la columna 16 de Equipos. */
function leerDanosExtra_(txt) {
  var out = [];
  try {
    var arr = JSON.parse(String(txt || '[]'));
    if (!Array.isArray(arr)) return out;
    arr.slice(0, LIMITES.danos).forEach(function (d) {
      var x = limpiarDano_(d);
      if (x) out.push({ kind: x.kind, severity: x.severity, reason: x.reason, by: x.by,
                        reportedAt: aISO_(x.reportedAt) });
    });
  } catch (e) {}
  return out;
}

/* =====================================================================
   HOJA "DAÑOS" (FALLAS Y HORAS PERDIDAS)
   ===================================================================== */
function abrirDano_(eq, fecha) {
  if (!eq.repair) return;
  var sh = hoja_(HOJAS.DANOS);
  if (filaAbierta_(sh, 2, eq.code, 12) > 0) { actualizarDano_(eq); return; }
  escribirDano_(eq, eq.repair, fecha);
}

/** Agrega una fila abierta en "Daños" (sin revisar si ya hay otra abierta: un equipo puede tener varios). */
function escribirDano_(eq, r, fecha) {
  var sh = hoja_(HOJAS.DANOS);
  var n = sh.getLastRow() + 1;
  sh.getRange(n, 1, 1, 12).setValues([[
    'D-' + Utilities.formatDate(fecha, ZONA_HORARIA, 'yyMMddHHmmss') + '-' + eq.code + '-' + n,
    eq.code, eq.type || '', r.kind || '', r.severity || '', r.reason || '', r.by || '',
    eq.board || '', fecha, '', '', 'Abierto'
  ]]);
  // Horas perdidas: si sigue abierta cuenta hasta ahora
  sh.getRange(n, 11).setFormula('=IF(I' + n + '="","",ROUND(IF(J' + n + '="",NOW()-I' + n + ',J' + n + '-I' + n + ')*24,1))');
  sh.getRange(n, 12).setFontColor('#b91c1c').setFontWeight('bold');
  sh.getRange(n, 9, 1, 2).setNumberFormat('dd/MM/yyyy HH:mm');
}

/** El daño principal es la fila abierta MÁS ANTIGUA del equipo; los adicionales vienen después. */
function actualizarDano_(eq) {
  if (!eq.repair) return;
  var sh = hoja_(HOJAS.DANOS);
  var n = filaAbiertaPrimera_(sh, eq.code, 12, null);
  if (n < 0) { abrirDano_(eq, aFecha_(eq.repair.reportedAt) || new Date()); return; }
  var r = eq.repair;
  sh.getRange(n, 4, 1, 4).setValues([[r.kind || '', r.severity || '', r.reason || '', r.by || '']]);
}

/** Daño adicional nuevo, o edición de uno ya abierto (prev = tipo y motivo anteriores). */
function agregarDanoExtra_(eq, d, prev, fecha) {
  var sh = hoja_(HOJAS.DANOS);
  if (prev) {
    var n = filaAbiertaPrimera_(sh, eq.code, 12, prev);
    if (n > 0) {
      sh.getRange(n, 4, 1, 4).setValues([[d.kind || '', d.severity || '', d.reason || '', d.by || '']]);
      return;
    }
  }
  escribirDano_(eq, d, aFecha_(d.reportedAt) || fecha);
}

function anularDano_(code) {
  var sh = hoja_(HOJAS.DANOS);
  var n = filaAbiertaPrimera_(sh, code, 12, null);
  if (n > 1) sh.deleteRow(n);
}

/**
 * Cierra daños del equipo. todos=true: todos los abiertos. resolved={kind,reason}: ese daño
 * (si no aparece, el más antiguo). Sin nada: el más antiguo (el principal).
 */
function cerrarDano_(code, fecha, resolved, todos) {
  var sh = hoja_(HOJAS.DANOS);
  var detalles = [];
  var limite = todos ? 50 : 1;
  for (var i = 0; i < limite; i++) {
    var n = filaAbiertaPrimera_(sh, code, 12, resolved);
    if (n < 0 && resolved) n = filaAbiertaPrimera_(sh, code, 12, null);
    if (n < 0) break;
    sh.getRange(n, 10).setValue(fecha).setNumberFormat('dd/MM/yyyy HH:mm');
    sh.getRange(n, 12).setValue('Reparado').setFontColor('#166534');
    var v = sh.getRange(n, 4, 1, 3).getValues()[0];
    detalles.push(v[0] + ' (' + v[1] + '): ' + v[2]);
  }
  return detalles.join(' | ');
}

/** Texto para comparar: la hoja no guarda el apóstrofo inicial que agrega texto_(). */
function sinApostrofo_(v) {
  return String(v === null || v === undefined ? '' : v).trim().replace(/^'/, '');
}

/** Fila abierta más antigua del equipo; si se da "coincide" ({kind, reason}), la primera que tenga ese tipo y motivo. */
function filaAbiertaPrimera_(sh, code, colEstado, coincide) {
  var last = sh.getLastRow();
  if (last < 2) return -1;
  var datos = sh.getRange(2, 1, last - 1, colEstado).getValues();
  for (var i = 0; i < datos.length; i++) {
    if (String(datos[i][1]).toUpperCase() !== String(code).toUpperCase() || datos[i][colEstado - 1] !== 'Abierto') continue;
    if (coincide && (sinApostrofo_(datos[i][3]) !== sinApostrofo_(coincide.kind) || sinApostrofo_(datos[i][5]) !== sinApostrofo_(coincide.reason))) continue;
    return i + 2;
  }
  return -1;
}

/* =====================================================================
   HOJA "TIEMPOS PERDIDOS" (ESTADÍAS EN R2 / TALLER)
   ===================================================================== */
function abrirEstadia_(eq, pizarra, fecha) {
  var sh = hoja_(HOJAS.TIEMPOS);
  if (filaAbierta_(sh, 1, eq.code, 8) > 0) cerrarEstadia_(eq.code, fecha);
  var motivo = eq.repair ? (eq.repair.kind + ': ' + eq.repair.reason) : (eq.notes || '');
  var n = sh.getLastRow() + 1;
  sh.getRange(n, 1, 1, 8).setValues([[eq.code, eq.type || '', pizarra, fecha, '', '', motivo, 'Abierto']]);
  sh.getRange(n, 6).setFormula('=IF(D' + n + '="","",ROUND(IF(E' + n + '="",NOW()-D' + n + ',E' + n + '-D' + n + ')*24,1))');
  sh.getRange(n, 4, 1, 2).setNumberFormat('dd/MM/yyyy HH:mm');
  sh.getRange(n, 8).setFontColor('#b91c1c').setFontWeight('bold');
}

function cerrarEstadia_(code, fecha) {
  var sh = hoja_(HOJAS.TIEMPOS);
  var n = filaAbierta_(sh, 1, code, 8);
  if (n < 0) return;
  sh.getRange(n, 5).setValue(fecha).setNumberFormat('dd/MM/yyyy HH:mm');
  sh.getRange(n, 8).setValue('Cerrado').setFontColor('#166534');
}

/* =====================================================================
   ESTADÍSTICAS PARA LA FICHA DE CADA EQUIPO EN LA PIZARRA
   ===================================================================== */
function calcularEstadisticas_() {
  var stats = {};
  function s(code) {
    code = String(code).toUpperCase();
    if (!stats[code]) stats[code] = { fallas: 0, horasFallas: 0, horasR2: 0, horasTaller: 0, horasNimac: 0, horasLlanta: 0 };
    return stats[code];
  }
  var ahora = new Date();

  var d = hoja_(HOJAS.DANOS);
  if (d.getLastRow() > 1) {
    d.getRange(2, 1, d.getLastRow() - 1, 12).getValues().forEach(function (f) {
      if (!f[1]) return;
      var x = s(f[1]);
      x.fallas++;
      x.horasFallas += horas_(f[8], f[9], ahora);
    });
  }
  var t = hoja_(HOJAS.TIEMPOS);
  if (t.getLastRow() > 1) {
    t.getRange(2, 1, t.getLastRow() - 1, 8).getValues().forEach(function (f) {
      if (!f[0]) return;
      var h = horas_(f[3], f[4], ahora);
      if (f[2] === 'R2') s(f[0]).horasR2 += h;
      else if (f[2] === 'Taller RYMMA' || f[2] === 'Taller') s(f[0]).horasTaller += h;
      else if (f[2] === 'Taller NIMAC') s(f[0]).horasNimac += h;
      else if (f[2] === 'Llanta') s(f[0]).horasLlanta += h;
    });
  }
  Object.keys(stats).forEach(function (k) {
    ['horasFallas', 'horasR2', 'horasTaller', 'horasNimac', 'horasLlanta'].forEach(function (p) {
      stats[k][p] = Math.round(stats[k][p] * 10) / 10;
    });
  });
  return stats;
}

/* =====================================================================
   VALIDACIÓN Y SEGURIDAD DE LOS DATOS RECIBIDOS
   Todo lo que llega de fuera (pizarra o API por URL) se limpia aquí ANTES
   de escribirlo en la hoja. Es la única entrada de datos de usuario.
   ===================================================================== */

/**
 * Texto seguro para la hoja: sin caracteres de control, con largo máximo y sin
 * poder convertirse en fórmula. Un texto que empieza con = + - @ se guardaría como
 * fórmula (p. ej. =IMPORTXML o =IMAGE podrían enviar datos a un servidor ajeno);
 * el apóstrofo inicial lo guarda como texto literal.
 * Llámala UNA sola vez por dato (limpiarEquipo_ ya lo hace).
 */
function texto_(v, max, multilinea) {
  var s = (v === null || v === undefined) ? '' : String(v);
  if (multilinea) {
    s = s.replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  } else {
    s = s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (s.length > max) s = s.substring(0, max).trim();
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function pizarraValida_(p) {
  return PIZARRAS_VALIDAS.indexOf(p) !== -1;
}

/** Severidad válida (Leve / Media / Alta); Mayor → Alta; cualquier otra cosa → Leve. */
function severidad_(v) {
  v = String(v === null || v === undefined ? '' : v).trim();
  if (v === 'Mayor') return 'Alta';
  return SEVERIDADES.indexOf(v) !== -1 ? v : 'Leve';
}

/** Convierte nombres antiguos de pizarra (Parqueo → Maquia). */
function pizarraNorm_(p) {
  p = String(p === null || p === undefined ? '' : p);
  return Object.prototype.hasOwnProperty.call(PIZARRAS_ANTIGUAS, p) ? PIZARRAS_ANTIGUAS[p] : p;
}

/** Daño validado y limpio (tipo, severidad, motivo, quién, fecha), o null si no tiene motivo. */
function limpiarDano_(d) {
  if (!d || typeof d !== 'object') return null;
  var motivo = texto_(d.reason, LIMITES.motivo);
  if (!motivo) return null;
  return {
    kind: TIPOS_FALLA.indexOf(d.kind) !== -1 ? d.kind : 'Falla mecánica',
    severity: severidad_(d.severity),
    reason: motivo,
    by: texto_(d.by, LIMITES.operador),
    reportedAt: fechaValida_(d.reportedAt)
  };
}

/** Tipo y motivo de un daño ya existente (para ubicarlo en la hoja), o null. */
function limpiarPrevio_(p) {
  if (!p || typeof p !== 'object') return null;
  var reason = texto_(p.reason, LIMITES.motivo);
  if (!reason) return null;
  return { kind: TIPOS_FALLA.indexOf(p.kind) !== -1 ? p.kind : 'Falla mecánica', reason: reason };
}

/** Devuelve un equipo validado y limpio, o null si no es válido. */
function limpiarEquipo_(crudo) {
  if (!crudo || typeof crudo !== 'object') return null;
  var code = String(crudo.code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!/^[A-Z0-9]{3}$/.test(code)) return null;
  var id = String(crudo.id || '');
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(id)) id = 'eq-' + code;

  var r = null;
  if (crudo.repair && typeof crudo.repair === 'object') {
    var motivo = texto_(crudo.repair.reason, LIMITES.motivo);
    if (motivo) {
      r = {
        kind: TIPOS_FALLA.indexOf(crudo.repair.kind) !== -1 ? crudo.repair.kind : 'Falla mecánica',
        severity: severidad_(crudo.repair.severity),
        reason: motivo,
        by: texto_(crudo.repair.by, LIMITES.operador),
        reportedAt: fechaValida_(crudo.repair.reportedAt)
      };
    }
  }
  var extras = [];
  if (r && Array.isArray(crudo.damages)) {
    crudo.damages.slice(0, LIMITES.danos).forEach(function (d) {
      var x = limpiarDano_(d);
      if (x) extras.push(x);
    });
  }
  return {
    id: id,
    code: code,
    type: texto_(crudo.type, LIMITES.tipo),
    family: texto_(crudo.family, LIMITES.frente),
    board: pizarraValida_(pizarraNorm_(crudo.board)) ? pizarraNorm_(crudo.board) : 'Maquia',
    operator: texto_(crudo.operator, LIMITES.operador),
    notes: texto_(crudo.notes, LIMITES.notas, true),
    boardSince: fechaValida_(crudo.boardSince),
    updatedAt: fechaValida_(crudo.updatedAt),
    repair: r,
    damages: extras
  };
}

/** Fecha válida (Date) o null. */
function fechaValida_(v) {
  var d = aFecha_(v);
  return d || null;
}

/** Fecha de un evento: la de la pizarra si es razonable (hasta 1 año atrás, sin futuro lejano); si no, ahora. */
function fechaEvento_(ts) {
  var d = aFecha_(ts);
  var ahora = new Date();
  if (!d) return ahora;
  var t = d.getTime();
  if (t > ahora.getTime() + 10 * 60000 || t < ahora.getTime() - 366 * 86400000) return ahora;
  return d;
}

/** Compara claves sin revelar, por el tiempo de respuesta, cuántos caracteres coinciden. */
function clavesIguales_(a, b) {
  a = String(a || '');
  b = String(b || '');
  var dif = a.length ^ b.length;
  var n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) dif |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return dif === 0;
}

function verificarApiExterna_() {
  if (!API_EXTERNA) throw new Error('La API por URL está desactivada');
  // Nunca abierta sin clave: sin CLAVE (o muy corta) nadie puede leer ni cambiar datos por URL
  if (String(CLAVE || '').length < CLAVE_MIN) {
    throw new Error('La API por URL necesita una CLAVE de al menos ' + CLAVE_MIN + ' caracteres en Code.gs');
  }
}

/** Mensaje para el cliente: los errores propios se muestran; los inesperados se guardan en el registro. */
function mensajeError_(err) {
  var msg = String(err && err.message ? err.message : err);
  console.error(msg);
  return msg.length > 200 ? msg.substring(0, 200) : msg;
}

/* =====================================================================
   UTILIDADES
   ===================================================================== */
function registrarMov_(fecha, eq, accion, desde, hacia, detalle, idEvento) {
  var sh = hoja_(HOJAS.MOVIMIENTOS);
  sh.appendRow([fecha, eq.code || '', eq.type || '', accion, desde || '', hacia || '', detalle || '', idEvento || '']);
  sh.getRange(sh.getLastRow(), 1).setNumberFormat('dd/MM/yyyy HH:mm');
}

/** Última fila con ese código cuyo estado sea "Abierto". */
function filaAbierta_(sh, colCodigo, code, colEstado) {
  var last = sh.getLastRow();
  if (last < 2) return -1;
  var ancho = Math.max(colCodigo, colEstado);
  var datos = sh.getRange(2, 1, last - 1, ancho).getValues();
  for (var i = datos.length - 1; i >= 0; i--) {
    if (String(datos[i][colCodigo - 1]).toUpperCase() === String(code).toUpperCase() &&
        datos[i][colEstado - 1] === 'Abierto') return i + 2;
  }
  return -1;
}

function horas_(ini, fin, ahora) {
  var a = aFecha_(ini);
  if (!a) return 0;
  var b = aFecha_(fin) || ahora;
  return Math.max(0, (b.getTime() - a.getTime()) / 3600000);
}

function esMantenimiento_(p) {
  return PIZARRAS_MANTENIMIENTO.indexOf(p) !== -1;
}

function hoja_(nombre) {
  return SpreadsheetApp.getActive().getSheetByName(nombre);
}

function aFecha_(v) {
  if (!v) return null;
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? null : v;
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function aISO_(v) {
  var d = aFecha_(v);
  return d ? d.toISOString() : '';
}

function verificarClave_(clave) {
  if (!CLAVE || !clavesIguales_(clave, CLAVE)) throw new Error('Clave incorrecta');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* =====================================================================
   EDICIONES HECHAS A MANO EN LA HOJA
   Si alguien corrige un dato directamente en Google Sheets, también se avisa
   a las pizarras abiertas para que lo muestren en segundos.
   ===================================================================== */
function onEdit() {
  try { marcarCambio_(); } catch (e) {}
}
