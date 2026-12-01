// Captura todas las pantallas de PortalZweite contra un backend Supabase SIMULADO.
// Uso: node capture.js [movil|escritorio|ambos] [filtro-regex]
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const RPC = require('./rpc');

const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP_DIR || path.join(__dirname, 'cap');
const VENDOR = path.join(__dirname, 'vendor');
const MODO = process.argv[2] || 'ambos';
const FILTRO = process.argv[3] ? new RegExp(process.argv[3]) : null;
fs.mkdirSync(CAP, { recursive: true });

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': '*' };
const VENDOR_MAP = [
  [/unpkg\.com\/@supabase\/supabase-js/, 'supabase.js'],
  [/jsqr@1\.4\.0/, 'jsqr.js'],
  [/jspdf@2\.5\.1/, 'jspdf.js'],
  [/jspdf-autotable/, 'autotable.js'],
  [/pdfjs-dist@3\.11\.174\/build\/pdf\.min\.js/, 'pdf.min.js'],
  [/pdfjs-dist@3\.11\.174\/build\/pdf\.worker\.min\.js/, 'pdf.worker.min.js'],
];
const log = [];
const rpcLog = new Set();

async function nuevoContexto(browser, tipo) {
  const base = tipo === 'movil'
    ? { ...devices['iPhone 13'] }
    : { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 };
  const ctx = await browser.newContext({ ...base, locale: 'es-CL', timezoneId: 'America/Santiago', colorScheme: 'light' });
  await ctx.route('**/*', async route => {
    const req = route.request(); const url = req.url();
    if (url.startsWith(BASE)) return route.continue();
    for (const [re, f] of VENDOR_MAP) if (re.test(url) && fs.existsSync(path.join(VENDOR, f))) return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/javascript' }, body: fs.readFileSync(path.join(VENDOR, f)) });
    if (/supabase\.co/.test(url)) {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const m = url.match(/\/rest\/v1\/rpc\/([a-z_0-9]+)/);
      if (m) {
        let args = {}; try { args = JSON.parse(req.postData() || '{}'); } catch (_) {}
        rpcLog.add(m[1]);
        const data = RPC.handle(m[1], args);
        if (data && data.__error) return route.fulfill({ status: 400, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(data.__error) });
        return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(data === undefined ? null : data) });
      }
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: '{}' });
    }
    if (/script\.google\.com/.test(url)) {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ ok: true, pdfUrl: 'https://drive.google.com/file/d/mock-nuevo/view', slidesUrl: 'https://docs.google.com/presentation/d/mock-nuevo/edit' }) });
    }
    if (/^https:\/\/(unpkg\.com|cdn\.jsdelivr\.net)\//.test(url)) return route.continue();
    log.push('[bloqueado] ' + req.method() + ' ' + url);
    return route.abort();
  });
  // WebSocket de Realtime: nunca se conecta al servidor real; se responde localmente.
  await ctx.routeWebSocket(/supabase\.co/, ws => {
    ws.onMessage(msg => {
      try {
        const j = JSON.parse(String(msg));
        if (Array.isArray(j)) { // serializer vsn 2: [join_ref, ref, topic, event, payload]
          const [jr, ref, topic, ev] = j;
          if (ev === 'phx_join' || ev === 'heartbeat' || ev === 'access_token') ws.send(JSON.stringify([jr, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: [{ id: 1, event: '*', schema: 'public', table: 'inventario_materiales' }] } }]));
        } else if (j && j.event) {
          if (j.event === 'phx_join' || j.event === 'heartbeat' || j.event === 'access_token') ws.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', ref: j.ref, payload: { status: 'ok', response: { postgres_changes: [{ id: 1, event: '*', schema: 'public', table: 'inventario_materiales' }] } } }));
        }
      } catch (_) {}
    });
  });
  return ctx;
}

const EXPANDIR = `
  html.cap-exp .pantalla { display:none !important; }
  html.cap-exp .modal:not(.oculto), html.cap-exp .pz-visor, html.cap-exp .es-informe-modal { position: relative !important; inset:auto !important; min-height:100vh; }
  html.cap-exp .modal-contenido, html.cap-exp .modal-admin-parte, html.cap-exp .pz-visor-caja, html.cap-exp .pz-visor-cuerpo { max-height:none !important; overflow:visible !important; }
`;

(async () => {
  const browser = await chromium.launch({ args: ['--lang=es-CL'] });
  const tipos = MODO === 'ambos' ? ['movil', 'escritorio'] : [MODO];
  for (const tipo of tipos) {
    const ctx = await nuevoContexto(browser, tipo);
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2026-11-27T15:42:00-03:00'));
    let paso = '';
    page.on('pageerror', e => log.push(`[${tipo}] [pageerror] (${paso}) ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.push(`[${tipo}] [console.${m.type()}] (${paso}) ${m.text().slice(0, 300)}`); });
    page.on('dialog', d => { log.push(`[${tipo}] [dialog] (${paso}) ${d.message().slice(0, 200)}`); d.dismiss().catch(() => {}); });
    page.on('download', d => d.cancel().catch(() => {}));

    let n = 0;
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const esperar = async (ms = 400) => {
      await page.waitForTimeout(ms);
      // esperar a que no quede ningún "Cargando" visible
      for (let i = 0; i < 30; i++) {
        const hay = await page.evaluate(() => Array.from(document.querySelectorAll('body *')).some(el => el.children.length === 0 && el.offsetParent !== null && /Cargando|Generando PDF…/.test(el.textContent)));
        if (!hay) break; await page.waitForTimeout(200);
      }
    };
    const shot = async (nombre, o = {}) => {
      n = o.num || n + 1;
      paso = nombre;
      const file = path.join(CAP, `${tipo}-${String(n).padStart(2, '0')}-${nombre}.png`);
      if (FILTRO && !FILTRO.test(nombre)) return;
      if (o.expandir) {
        await page.evaluate(css => { let s = document.getElementById('cap-css'); if (!s) { s = document.createElement('style'); s.id = 'cap-css'; s.textContent = css; document.head.appendChild(s); } document.documentElement.classList.add('cap-exp'); window.scrollTo(0, 0); }, EXPANDIR);
        await page.waitForTimeout(150);
      }
      await page.screenshot({ path: file, fullPage: o.fullPage !== false });
      if (o.fullPage !== false && !o.expandir) {
        const largo = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
        if (largo > 2.5) await page.screenshot({ path: file.replace(/\.png$/, '-vista.png'), fullPage: false });
      }
      if (o.expandir) await page.evaluate(() => document.documentElement.classList.remove('cap-exp'));
      console.log('ok', path.basename(file));
    };
    const top = () => page.evaluate(() => window.scrollTo(0, 0));

    // 01 Login
    paso = 'login';
    await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
    await shot('login');
    await page.fill('#loginUsuario', '225'); await page.fill('#loginContrasena', 'mala');
    await page.click('text=Ingresar'); await page.waitForTimeout(400);
    await shot('login-error');
    await page.fill('#loginContrasena', 'Germania225!');
    await page.click('text=Ingresar');
    await page.waitForSelector('#pantallaMenu:not(.oculto)');
    await esperar();
    await shot('menu');

    // Emergencia
    await ev(() => mostrarPantalla('emergencia')); await esperar(); await top();
    await shot('emergencia-vacia');
    // llenar
    await page.fill('#emFecha', '2026-11-27');
    await page.fill('#emHoraInicio', '1412'); await page.fill('#emHoraTermino', '1535');
    await page.fill('#emMandoCBPM', 'C-2');
    await ev(() => { EMERG_Mando_COMPANIA = { clave: '226', nombre: 'Felipe Andrade Gallardo' }; renderMandoCompaniaElegido(); });
    for (const m of ['B-1', 'R-1']) { await page.fill('#tagIn_emMaquinas', m); await page.press('#tagIn_emMaquinas', 'Enter'); }
    await page.fill('#emTipoActo', '10-0-1'); await page.fill('#emDireccion', 'Pasaje Los Aromos 1234, Población Mirasol');
    await page.fill('#emPropietario', 'Juan Pérez Soto 11.111.111-1'); await page.fill('#emContacto', '+56 9 8765 4321');
    await page.fill('#emObsAntecedentes', 'Incendio en vivienda de dos pisos, fuego controlado en cocina del primer piso. Se ventila estructura.');
    await page.check('.emMatMayor[value="B-2"]'); await page.check('.emMatMayor[value="HX-2"]'); await page.check('#emBombaB2');
    await ev(() => {
      EMERG_CONDUCTORES['B-2'] = { clave: '228', nombre: 'Diego Vargas Mansilla' }; renderConductorUnidadElegido('B-2');
      EMERG_CONDUCTORES['HX-2'] = { clave: '239', nombre: 'Nicolás Riquelme Ampuero' }; renderConductorUnidadElegido('HX-2');
      TAGS_MATERIAL['emMat_B-2'] = [{ nombre: 'Manguera 52 mm', cantidad: 3 }, { nombre: 'Pitón Elkhart', cantidad: 1 }, { nombre: 'ERA', cantidad: 4 }]; renderTagsMaterial('emMat_B-2');
      TAGS_MATERIAL['emMat_HX-2'] = [{ nombre: 'Escala 2 cuerpos', cantidad: 1 }]; renderTagsMaterial('emMat_HX-2');
      const add = (cat, cl) => cl.forEach(c => { const p = DB.directorio.todos.find(x => x.clave === c); agregarAsistente(cat, p); });
      add('honorarios', ['219']); add('activos', ['225', '226', '227', '228', '230', '231', '239', '242']); add('aspirantes', ['Asp-1', 'Asp-2']);
      renderChipsAsistencia('confederados');
    });
    await page.fill('#emKmSalida_B-2', '84512'); await page.fill('#emKmRegreso_B-2', '84521');
    await page.fill('#emKmSalida_HX-2', '61230'); await page.fill('#emKmRegreso_HX-2', '61238');
    await top();
    await shot('emergencia-llena');
    await page.click('#busq_em_activos'); await page.waitForTimeout(200);
    await shot('emergencia-buscador-abierto', { fullPage: false });
    await page.evaluate(() => document.getElementById('busq_em_activos').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(150);
    await shot('emergencia-buscador-abierto-scroll', { fullPage: false });
    await page.click('body', { position: { x: 5, y: 5 } }).catch(() => {});
    // validación
    await ev(() => { document.getElementById('emHoraTermino').value = ''; guardarEmergencia(); }); await page.waitForTimeout(200);
    await page.evaluate(() => document.getElementById('emMensaje').scrollIntoView({ block: 'center' }));
    await shot('emergencia-error-validacion', { fullPage: false });
    await page.fill('#emHoraTermino', '1535');
    await ev(() => guardarEmergencia());
    await page.waitForSelector('#pantallaEmergenciaFinal:not(.oculto)', { timeout: 8000 }).catch(() => log.push(`[${tipo}] pantalla final no apareció`));
    await esperar(); await top();
    await shot('emergencia-final');
    await ev(() => mostrarResultadoEmergencia('2026-233', false, null, 'Apps Script devolvió un error: Exceeded maximum execution time')); await top();
    await shot('emergencia-final-pdf-error');

    // Guardia
    await ev(() => mostrarPantalla('guardia')); await esperar(800); await top();
    await shot('guardia');
    await ev(() => { document.getElementById('guFecha').value = '2026-11-25'; document.getElementById('guTipo').value = 'Diurna'; cargarGuardiaExistente(); }); await esperar(600); await top();
    await shot('guardia-nueva');

    // Perfil
    await ev(() => mostrarPantalla('perfil')); await esperar(800); await top();
    await shot('perfil');
    await ev(() => { document.getElementById('pfModo').value = 'anual'; document.getElementById('pfModo').dispatchEvent(new Event('change')); cargarPerfil(); }); await esperar(800); await top();
    await shot('perfil-anual');

    // Inventario
    await ev(() => mostrarPantalla('inventario')); await esperar(); await top();
    await shot('inv-mapa');
    await ev(() => clicCompartimentoMapa('G3')); await page.waitForTimeout(200);
    await shot('inv-mapa-modal-compartimento', { fullPage: false });
    await ev(() => cerrarModalMapaAccion());
    await ev(() => mostrarTab('inventario')); await esperar(); await top();
    await shot('inv-inventario');
    await ev(() => { document.getElementById('filtroMaquina').value = 'B-2'; document.getElementById('filtroCortina').value = 'G3'; renderInventario(); }); await top();
    await shot('inv-inventario-filtrado-B2-G3');
    await ev(() => { document.getElementById('filtroMaquina').value = ''; document.getElementById('filtroCortina').value = ''; document.getElementById('filtroTexto').value = 'zzz'; renderInventario(); });
    await shot('inv-inventario-vacio');
    await ev(() => { document.getElementById('filtroTexto').value = ''; renderInventario(); });
    await ev(() => abrirModalEditar(DB.inventario.find(i => i.requiere_carga && i.nombre.startsWith('Cámara')) || DB.inventario[5])); await page.waitForTimeout(250);
    await shot('inv-modal-editar', { fullPage: false });
    await shot('inv-modal-editar-completo', { expandir: true });
    await ev(() => cerrarModalEditar());
    await ev(() => mostrarTab('bitacora')); await esperar(); await top();
    await shot('inv-bitacora');
    await ev(() => cargarHistorialGlobalBitacoras()); await esperar(); await top();
    await shot('inv-bitacora-historial-consultado');
    await ev(() => abrirModalBitacora(DB.inventario.find(i => i.requiere_carga) || DB.inventario[0])); await page.waitForTimeout(250);
    await shot('inv-modal-bitacora', { fullPage: false });
    await shot('inv-modal-bitacora-completo', { expandir: true });
    await ev(() => abrirHistorialBitacora()); await esperar();
    await shot('inv-modal-historial-bitacora', { fullPage: false });
    await ev(() => { cerrarHistorialBitacora(); cerrarModalBitacora(); });
    await ev(() => mostrarTab('cargas')); await esperar(); await top();
    await shot('inv-cargas');
    await ev(() => mostrarTab('agregar')); await esperar(); await top();
    await shot('inv-agregar');
    await ev(() => mostrarTab('usuarios')); await esperar(); await top();
    await shot('inv-usuarios');
    await ev(() => { mostrarTab('auditoria'); cargarAuditoriaConFiltros(); }); await esperar(); await top();
    await shot('inv-auditoria');
    await ev(() => toggleDetalleAuditoria(document.querySelector('.audit-card'))); await top();
    await shot('inv-auditoria-detalle-abierto', { fullPage: false });
    await ev(() => mostrarTab('cuenta')); await esperar(); await top();
    await shot('inv-cuenta');

    // Panel admin
    await ev(() => mostrarPantalla('admin')); await esperar(800); await top();
    await shot('admin-emergencias');
    await ev(() => { document.getElementById('adEmTexto').value = 'zzzz'; cargarAdminEmergencias(); }); await esperar();
    await shot('admin-emergencias-sin-resultados');
    await ev(() => { document.getElementById('adEmTexto').value = ''; cargarAdminEmergencias(); }); await esperar();
    const idParte = await ev(() => { const b = document.querySelector('.admin-parte-acciones .btn-secundario'); return Number(b.getAttribute('onclick').match(/\d+/)[0]); });
    await ev(id => abrirEditorParteAdmin(id), idParte); await esperar(600);
    await shot('admin-modal-editar-parte', { fullPage: false });
    await shot('admin-modal-editar-parte-completo', { expandir: true });
    await ev(id => verPDFParteAdmin(id), idParte);
    await page.waitForSelector('#pzVisorCuerpo canvas, #pzVisorCuerpo iframe, #pzVisorMsg.mensaje-error', { timeout: 20000 }).catch(() => log.push(`[${tipo}] visor PDF no terminó`));
    await page.waitForTimeout(800);
    await shot('admin-visor-pdf', { fullPage: false });
    await shot('admin-visor-pdf-completo', { expandir: true });
    await page.evaluate(() => { const v = document.getElementById('pzVisorPDF'); if (v) v.remove(); cerrarEditorParteAdmin(); });
    await ev(id => eliminarParteAdmin(id), idParte); await page.waitForTimeout(400);
    await shot('admin-confirmar-eliminar-parte', { fullPage: false });
    await page.keyboard.press('Escape');
    await ev(() => mostrarAdminTab('guardias')); await esperar(); await top();
    await shot('admin-guardias');
    await ev(() => mostrarAdminTab('auditoria')); await esperar(); await top();
    await shot('admin-auditoria');
    await ev(() => mostrarAdminTab('personal')); await esperar(); await top();
    await shot('admin-personal');
    await ev(() => abrirModalAdminPersonal('editar', ADMIN_PERSONAL_CACHE.find(p => p.usuario === '226'))); await page.waitForTimeout(250);
    await shot('admin-modal-personal', { fullPage: false });
    await shot('admin-modal-personal-completo', { expandir: true });
    await ev(() => cerrarModalAdminPersonal());
    await ev(() => abrirModalAdminPersonal('nuevo')); await page.waitForTimeout(250);
    await shot('admin-modal-personal-nuevo', { fullPage: false });
    await ev(() => cerrarModalAdminPersonal());

    // Estadísticas
    await ev(() => mostrarAdminTab('estadisticas')); await esperar(1000); await top();
    await shot('stats-resumen');
    for (const s of ['maquinas', 'actos', 'top', 'asistencia', 'canjes', 'aspirantes', 'guardias']) {
      await ev(k => esSub(k), s); await esperar(); await top();
      await shot('stats-' + s);
    }
    await ev(() => esSub('persona')); await esperar(); await top();
    await shot('stats-persona-vacia');
    await ev(() => esPersona('226')); await esperar(); await top();
    await shot('stats-persona');
    await ev(() => esSub('llamados')); await esperar(); await top();
    await shot('stats-llamados');
    const pid = await ev(() => { esLlFecha('2026-11-27'); const b = document.querySelector('#esLlRes .es-ll-acc .btn-secundario'); return b ? Number(b.getAttribute('onclick').match(/\d+/)[0]) : null; });
    if (pid) { await ev(id => esLlAbrir(id), pid); }
    await esperar(); await top();
    await shot('stats-llamados-asistencia');
    if (pid) {
      await ev(id => esLlFicha(id), pid); await esperar(600);
      await shot('stats-llamados-ficha', { fullPage: false });
      await shot('stats-llamados-ficha-completa', { expandir: true });
      await page.evaluate(() => { const f = document.getElementById('esLlFicha'); if (f) f.remove(); });
    }
    await ev(() => esInforme()); await page.waitForTimeout(300);
    await shot('stats-modal-informe-pdf', { fullPage: false });
    await page.evaluate(() => { const m = document.getElementById('esInformeModal'); if (m) m.remove(); });
    await ev(() => { esSub('resumen'); esRapido('30'); }); await esperar(); await top();
    await shot('stats-resumen-ultimos-30-dias');
    await ev(() => { esFiltro('desde', '2030-01-01'); }); await esperar(); await top();
    await shot('stats-sin-datos');

    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(CAP, '_log.txt'), log.join('\n') + '\n\nRPCs llamados: ' + Array.from(rpcLog).sort().join(', ') + '\n');
  console.log(log.join('\n'));
  console.log('RPCs:', Array.from(rpcLog).sort().join(', '));
})().catch(e => { console.error(e); process.exit(1); });
