'use strict';
/** Como `unaccent` en la base: compara sin tildes ni mayúsculas. */
const plano = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const D = require('./data');
const { P, nombre, ADMIN } = D;

const sinInterno = p => { const o = { ...p }; delete o._asis; return o; };
const pad = n => String(n).padStart(2, '0');

/** Personas dadas de baja (como `sql/dar_de_baja.sql`). */
const BAJAS = { '252': '2026-10-02T12:00:00-03:00' };
/** Solo quienes están en las listas. */
const PERS = () => D.PERSONAS.filter(p => !BAJAS[p[0]]);
function directorio() {
  const per = c => PERS().filter(p => p[2] === c).map(p => ({ clave: p[0], nombre: p[1] }));
  return {
    honorarios: per('honorarios'), activos: per('activos'), confederados: per('confederados'), aspirantes: per('aspirantes'),
    conductores: PERS().filter(p => p[4]).map(p => ({ clave: p[0], nombre: p[1] })).concat(D.RENTADO.rentado === false ? [] : [{ clave: D.RENTADO.clave, nombre: D.RENTADO.nombre }]),
    rentados: D.RENTADO.rentado === false ? [] : [{ clave: D.RENTADO.clave, nombre: D.RENTADO.nombre }],
    jefes: PERS().filter(p => p[3] === 'Oficial' || p[0] === ADMIN).map(p => ({ clave: p[0], nombre: p[1] })),
    todos: PERS().map(p => ({ clave: p[0], nombre: p[1] }))
  };
}
function usuarios() {
  return D.PERSONAS.map(p => ({
    usuario: p[0], nombre: p[1], nombre_persona: p[1], permisos: p[3],
    contrasena: 'Germania' + p[0].replace(/\D/g, '') + '!', es_encargado: p[5], es_conductor: p[4], lista: p[0] !== '251' && !BAJAS[p[0]], categoria: p[2], foto_url: null, conductor_rentado: false, baja_en: BAJAS[p[0]] || null
  })).concat([{ usuario: D.RENTADO.clave, nombre: D.RENTADO.nombre, nombre_persona: D.RENTADO.nombre, permisos: 'Voluntario', contrasena: 'Germania262!', es_encargado: false, es_conductor: true, lista: false, categoria: 'activos', foto_url: null, conductor_rentado: D.RENTADO.rentado !== false, baja_en: null }]).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
function rango(desde, hasta) {
  if (!desde) { const h = D.HOY; return { desde: h.slice(0, 8) + '01', hasta: h.slice(0, 8) + '30' }; }
  return { desde, hasta };
}
function ranking(desde, hasta) {
  const r = rango(desde, hasta); const cnt = {};
  D.partes.filter(p => !p.es_prueba && p.fecha_inicio >= r.desde && p.fecha_inicio <= r.hasta).forEach(p => p._asis.forEach(c => { cnt[c] = (cnt[c] || 0) + 1; }));
  const lista = Object.keys(cnt).map(c => ({ clave: c, nombre: nombre(c), total: cnt[c], foto_url: null })).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre));
  lista.forEach((x, i) => { x.pos = i > 0 && lista[i - 1].total === x.total ? lista[i - 1].pos : i + 1; });
  const iy = lista.findIndex(x => x.clave === ADMIN);
  return { top: lista.slice(0, 8), yo: iy >= 0 ? lista[iy] : null, arriba: iy > 0 ? lista[iy - 1] : null, abajo: iy >= 0 && iy < lista.length - 1 ? lista[iy + 1] : null };
}
function perfil(desde, hasta) {
  const r = rango(desde, hasta);
  const gs = D.guardias.filter(g => g.fecha >= r.desde && g.fecha <= r.hasta);
  const yo = g => g.integrantes.find(i => i.clave === ADMIN && i.de_turno);
  const cuenta = (t, f) => gs.filter(g => g.tipo === t && yo(g) && f(yo(g))).length;
  const mis = gs.filter(yo);
  const fechasG = new Set(mis.map(g => g.fecha));
  const ps = D.partes.filter(p => !p.es_prueba && p.fecha_inicio >= r.desde && p.fecha_inicio <= r.hasta && p._asis.includes(ADMIN));
  return {
    desde: r.desde, hasta: r.hasta,
    diurnaV: cuenta('Diurna', i => !i.es_jefe && !i.es_conductor), diurnaC: cuenta('Diurna', i => i.es_conductor), diurnaJ: cuenta('Diurna', i => i.es_jefe),
    nocturnaV: cuenta('Nocturna', i => !i.es_jefe && !i.es_conductor), nocturnaC: cuenta('Nocturna', i => i.es_conductor), nocturnaJ: cuenta('Nocturna', i => i.es_jefe),
    totalGuardias: mis.length, emergenciasEnGuardia: ps.filter(p => fechasG.has(p.fecha_inicio)).length,
    pctAsistencia: Math.round(ps.length / Math.max(1, D.partes.filter(p => !p.es_prueba && p.fecha_inicio >= r.desde && p.fecha_inicio <= r.hasta).length) * 100),
    partesAsistencia: ps.slice().reverse().map(p => ({ codigo: p.codigo, fecha: p.fecha_inicio, tipoActo: p.tipo_acto, enGuardia: fechasG.has(p.fecha_inicio) })),
    emergenciasFuera: ps.filter(p => !fechasG.has(p.fecha_inicio)).reverse().map(p => ({ codigo: p.codigo, fecha: p.fecha_inicio, tipoActo: p.tipo_acto, enGuardia: false }))
  };
}
function resumenAnual(anio, clave) {
  const c = clave || ADMIN; const d1 = anio + '-01-01', d2 = anio + '-12-31';
  if (!P[c]) throw new Error('No existe la persona con clave ' + c);
  const em = D.partes.filter(p => !p.es_prueba && p.fecha_inicio >= d1 && p.fecha_inicio <= d2 && /^\s*(10|6)\s*([-–—]|$)/.test(p.tipo_acto));
  const mias = em.filter(p => p._asis.includes(c));
  const dur = p => { if (!p.hora_inicio || !p.hora_termino) return null; const m = s => +s.slice(0, 2) * 60 + +s.slice(3, 5); const d = (m(p.hora_termino) - m(p.hora_inicio) + 1440) % 1440; return d > 0 && d <= 720 ? d : null; };
  const fam = t => { const m = String(t).trim().replace(/[–—]/g, '-').match(/^(\d+(?:-\d+)?)/); return m ? m[1] : 'Otros'; };
  const tipos = {}; mias.forEach(p => { const f = fam(p.tipo_acto); tipos[f] = (tipos[f] || 0) + 1; });
  const meses = Array(12).fill(0); mias.forEach(p => { meses[+p.fecha_inicio.slice(5, 7) - 1]++; });
  const conD = mias.map(p => ({ p, d: dur(p) })).filter(x => x.d != null).sort((a, b) => b.d - a.d || a.p.fecha_inicio.localeCompare(b.p.fecha_inicio));
  const junto = {}; mias.forEach(p => p._asis.forEach(o => { if (o !== c) junto[o] = (junto[o] || 0) + 1; }));
  const orden = Object.keys(junto).sort((a, b) => junto[b] - junto[a] || a.localeCompare(b)); const top = orden[0];
  // Duplas para toda la compañía: el par con más llamados juntos, y así entre los que siguen libres (mín. 3).
  const pares = {}; em.forEach(p => { const as = [...new Set(p._asis)].sort(); as.forEach((x, i) => as.slice(i + 1).forEach(y => { const k = x + '|' + y; pares[k] = (pares[k] || 0) + 1; })); });
  const usados = new Set(); let dupla = null;
  for (const [k, n] of Object.entries(pares).filter(e => e[1] >= 3).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const [x, y] = k.split('|'); if (usados.has(x) || usados.has(y)) continue;
    if (x === c || y === c) { const o = x === c ? y : x; dupla = { clave: o, nombre: nombre(o), juntos: n }; break; }
    usados.add(x); usados.add(y);
  }
  const inas = i => !i.de_turno && /^\s*(falla|injustificad[oa]s?|justificad[oa]s?)(\s|$|[–—:·,-])/i.test(i.observacion || '');
  const gu = D.guardias.filter(g => g.fecha >= d1 && g.fecha <= d2).map(g => ({ g, i: g.integrantes.find(i => i.clave === c && !inas(i)) })).filter(x => x.i);
  return {
    anio, clave: c, nombre: nombre(c), emergencias: mias.length, totalCia: em.length,
    minutos: conD.reduce((s, x) => s + x.d, 0), conDuracion: conD.length,
    larga: conD[0] ? { min: conD[0].d, fecha: conD[0].p.fecha_inicio, tipo: conD[0].p.tipo_acto.trim() } : null,
    tipos: Object.keys(tipos).map(k => ({ acto: k, n: tipos[k] })).sort((a, b) => b.n - a.n || a.acto.localeCompare(b.acto)),
    meses, guardias: gu.length, noches: gu.filter(x => x.g.tipo === 'Nocturna').length,
    jefe: gu.filter(x => x.i.es_jefe).length, conductor: gu.filter(x => x.i.es_conductor && !x.i.es_jefe).length,
    companero: top ? { clave: top, nombre: nombre(top), juntos: junto[top] } : null,
    companeros: orden.slice(0, 3).map(o => ({ clave: o, nombre: nombre(o), juntos: junto[o] })), dupla
  };
}
function resumenCia(anio) {
  const d1 = anio + '-01-01', d2 = anio + '-12-31';
  const em = D.partes.filter(p => !p.es_prueba && p.fecha_inicio >= d1 && p.fecha_inicio <= d2 && /^\s*(10|6)\s*([-–—]|$)/.test(p.tipo_acto));
  const m = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
  const dur = p => { if (!p.hora_inicio || !p.hora_termino) return null; const d = (m(p.hora_termino) - m(p.hora_inicio) + 1440) % 1440; return d > 0 && d <= 720 ? d : null; };
  const fam = t => { const x = String(t).trim().replace(/[–—]/g, '-').match(/^(\d+(?:-\d+)?)/); return x ? x[1] : 'Otros'; };
  const cuenta = (lista, k) => { const o = {}; lista.forEach(x => { const v = k(x); o[v] = (o[v] || 0) + 1; }); return o; };
  const ordenar = (o, n) => Object.keys(o).sort((a, b) => o[b] - o[a] || a.localeCompare(b)).slice(0, n);
  const conD = em.map(p => ({ p, d: dur(p) })).filter(x => x.d != null).sort((a, b) => b.d - a.d || a.p.fecha_inicio.localeCompare(b.p.fecha_inicio));
  const porDia = cuenta(em, p => p.fecha_inicio), dia = ordenar(porDia, 1)[0];
  const tipos = cuenta(em, p => fam(p.tipo_acto));
  const ids = new Set(em.map(p => p.id));
  const carros = {}; D.unidades.filter(u => ids.has(u.parte_id) && u.unidad).forEach(u => { (carros[u.unidad] = carros[u.unidad] || new Set()).add(u.parte_id); });
  const nCarros = {}; Object.keys(carros).forEach(k => { nCarros[k] = carros[k].size; });
  const asis = []; em.forEach(p => [...new Set(p._asis)].forEach(c => asis.push(c)));
  const porVol = cuenta(asis, c => c);
  const serie = (n, k) => { const v = Array(n).fill(0); em.forEach(p => { const i = k(p); if (i != null) v[i]++; }); return v; };
  return {
    anio, hasta: em.reduce((a, p) => (p.fecha_inicio > a ? p.fecha_inicio : a), '') || null, total: em.length,
    minutos: conD.reduce((s, x) => s + x.d, 0),
    larga: conD[0] ? { min: conD[0].d, fecha: conD[0].p.fecha_inicio, tipo: conD[0].p.tipo_acto.trim() } : null,
    diaPeak: dia ? { fecha: dia, n: porDia[dia] } : null,
    tipos: ordenar(tipos, 5).map(k => ({ acto: k, n: tipos[k] })),
    carros: ordenar(nCarros, 6).map(k => ({ unidad: k, n: nCarros[k] })),
    top: ordenar(porVol, 5).map(c => ({ clave: c, nombre: nombre(c), n: porVol[c] })),
    meses: serie(12, p => +p.fecha_inicio.slice(5, 7) - 1),
    dias: serie(7, p => (new Date(p.fecha_inicio + 'T12:00:00').getDay() + 6) % 7),
    horas: serie(24, p => (p.hora_inicio ? +p.hora_inicio.slice(0, 2) : null)),
    asistencias: asis.length, voluntarios: Object.keys(porVol).length
  };
}
// Filas que el servidor agrega por preselección (cubren cuartel), como hace _pd_sync_preselecciones.
function asistenciaPreseleccion(p) {
  if (p.es_prueba) return [];
  const [ini, fin] = horarioParte(p), ya = new Set(D.asistencia.filter(a => a.parte_id === p.id).map(a => a.clave)), res = [];
  PRESEL.filter(ps => presCruza(ps, ini, fin)).forEach(ps => ps.personas.forEach(c => {
    if (ya.has(c)) return; ya.add(c);
    res.push({ id: 900000 + res.length, parte_id: p.id, clave: c, nombre: nombre(c), categoria: P[c].cat, cuartel: true, preseleccion_id: ps.id });
  }));
  return res;
}
function fichaParte(id) {
  const p = D.partes.find(x => x.id === Number(id)); if (!p) return null;
  return {
    parte: sinInterno(p),
    unidades: D.unidades.filter(u => u.parte_id === p.id),
    asistencia: D.asistencia.filter(a => a.parte_id === p.id).concat(asistenciaPreseleccion(p)),
    guardias: D.guardias.filter(g => g.emergencias.some(e => e.parte_id === p.id)).map(g => ({ id: g.id, uid: g.uid, fecha: g.fecha, tipo: g.tipo }))
  };
}
function payloadPdf(id) {
  const f = fichaParte(id); if (!f) return null; const p = f.parte;
  const o = {
    idParte: p.codigo, filaReporte: String(p.numero), fechaInicio: p.fecha_inicio, horaInicio: p.hora_inicio.slice(0, 5), horaTermino: p.hora_termino.slice(0, 5),
    horaCierreParte: p.hora_cierre.slice(0, 5), mandoCBPM: p.mando_cbpm, mandoCompania: p.mando_compania, maquinas: p.maquinas_concurrentes || '',
    tipoActo: p.tipo_acto, direccion: p.direccion, ciudad: p.ciudad, propietarioRut: p.propietario_rut, encargadoRut: p.encargado_rut, contacto: p.contacto,
    observacionesAntecedentes: p.observaciones_antecedentes, bombaInterna: (p.bomba_interna || []).join(', '), observacionesMaterialMayor: p.observaciones_material_mayor,
    asistenciaClaves: f.asistencia.map(a => a.clave), asistenciaCuartel: f.asistencia.filter(a => a.cuartel).map(a => a.clave), sesion: { nombre: nombre(ADMIN), clave: ADMIN }, nombresPorClave: Object.fromEntries(D.PERSONAS.map(x => [x[0], x[1]]))
  };
  f.unidades.forEach(u => { const k = u.unidad.replace('-', ''); o['conductor' + k] = u.conductor ? nombre(u.conductor) + ' (' + u.conductor + ')' : ''; o['kmRegreso' + k] = u.km_regreso; o['kmSalida' + k] = u.km_salida; o['materialMenor' + k] = u.material_menor; });
  return o;
}
function statsDatos() {
  return {
    partes: D.partes.map(p => ({ id: p.id, c: p.codigo, f: p.fecha_inicio, hi: p.hora_inicio.slice(0, 5), ht: p.hora_termino.slice(0, 5), t: p.tipo_acto, d: p.direccion, m: p.material_mayor, p: p.es_prueba, x: !!(p.legacy && p.legacy.origen === 'excel_2026'), r: p.reportado_por, a: D.asistencia.filter(s => s.parte_id === p.id).map(s => [s.clave, s.categoria, !!s.cuartel]), u: D.unidades.filter(u => u.parte_id === p.id).sort((a, b) => a.id - b.id).map(u => [u.unidad, u.conductor || null]) })),
    guardias: D.guardias.map(g => ({ id: g.id, f: g.fecha, t: g.tipo, x: g.creado_por === 'Importación Excel', cp: g.creado_por, i: g.integrantes.map(i => [i.clave, i.de_turno, i.observacion, i.es_jefe, i.es_conductor]) })),
    cargos: D.ASIGNACIONES.map(x => [x.cargo, x.usuario, x.desde, x.hasta, x.desde_hora || '00:00', x.hasta_hora || null]),
    personas: D.PERSONAS.map(p => [p[0], p[1], p[2], p[0] !== '251', p[3], false]).concat([[D.RENTADO.clave, D.RENTADO.nombre, 'activos', false, 'Voluntario', D.RENTADO.rentado !== false]]).sort((a, b) => a[1].localeCompare(b[1], 'es'))
  };
}

const ESTADOS = [
  ...['Asignado', 'En bodega', 'Prestado'].map(o => ({ tipo: 'Estado Asignacion', opcion: o })),
  ...['Operativo', 'No operativo', 'En mantención'].map(o => ({ tipo: 'Estado Operativo', opcion: o })),
  ...['Nuevo', 'Bueno', 'Regular', 'Malo'].map(o => ({ tipo: 'Condicion', opcion: o }))
];

const opts = { failPerfil: false };

// Titulares de cargos operativos: tienen «Oficial» o «Ayudante» por su cargo.
// Períodos con hora (como `sql/cargos_hora.sql`): incluye el inicio y no el término. El reloj del mock es 15:42.
const iniCargo = x => x.desde + 'T' + (x.desde_hora || '00:00');
const finCargo = x => (!x.hasta ? '9999' : x.hasta_hora ? x.hasta + 'T' + x.hasta_hora : D.addDays(x.hasta, 1) + 'T00:00');
const cerrarCargo = (x, n) => { const conHora = (n.desde_hora || '00:00') !== '00:00'; x.hasta = conHora ? n.desde : D.addDays(n.desde, -1); x.hasta_hora = conHora ? n.desde_hora : null; };
const porCargo = rol => D.ASIGNACIONES.filter(x => iniCargo(x) <= D.HOY + 'T15:42' && finCargo(x) > D.HOY + 'T15:42' && D.CARGOS.some(c => c.clave === x.cargo && c.categoria === 'operativo' && (c.rol || 'oficial') === rol)).map(x => x.usuario);
// Roles y preselecciones (en memoria).
const PERMISOS = ['emergencias', 'emergencias_editar', 'guardias', 'estadisticas', 'auditoria', 'tarjeta_cia', 'preselecciones', 'preselecciones_todas'];
const ROLES = [
  { rol: 'ayudante', nombre: 'Ayudante', permisos: ['preselecciones'], personas: ['226'] },
  { rol: 'oficial', nombre: 'Oficial', permisos: ['tarjeta_cia'], personas: [] }
];
const PRESEL = [];
let PRESEL_N = 0;
const horarioParte = p => {
  const ini = p.fecha_inicio + 'T' + p.hora_inicio.slice(0, 5);
  const ht = p.hora_termino ? p.hora_termino.slice(0, 5) : p.hora_inicio.slice(0, 5);
  const fin = (ht < p.hora_inicio.slice(0, 5) ? D.addDays(p.fecha_inicio, 1) : p.fecha_inicio) + 'T' + ht;
  return [ini, fin];
};
const presCruza = (ps, ini, fin) => ps.tramos.some(t => t.inicio <= fin && t.fin >= ini);
const presJson = ps => ({ ...ps, puede_editar: true,
  personas: ps.personas.map(c => ({ clave: c, nombre: nombre(c) })),
  partes: D.partes.filter(p => !p.es_prueba && presCruza(ps, ...horarioParte(p))).length });
const INV = {};
let INV_N = 0;

// Turnos semanales simulados (domingo a sábado), con nombres inventados del padrón de prueba.
const corto = c => { const n = D.P[c].nombre.split(' '); return n[0] + ' ' + n[n.length - 2]; };
const GRUPOS = [
  ['201', '226', ['227', '228', '230', '232']], ['202', '231', ['233', '235', '236', '237']],
  ['203', '239', ['240', '241', '242', '243']], ['204', '219', ['244', '245', '246', '247']],
];
const REF = ['248', '249', '250', '252', '215', '229'];
const TURNOS = [];
for (let i = 0, d = '2026-09-27'; d <= '2026-12-27'; i++, d = D.addDays(d, 7)) {
  const [of, resp, ints] = GRUPOS[i % 4], navidad = d === '2026-12-20', sinOficial = d === '2026-12-27';
  TURNOS.push({
    id: i + 1, desde: d, hasta: D.addDays(d, 6), oficial: sinOficial ? null : of, responsable: corto(sinOficial ? '226' : resp), integrantes: ints.map(corto),
    refuerzo_viernes: navidad ? 'GUARDIA NAVIDAD' : corto(REF[i % 6]), refuerzo_sabado: corto(REF[(i + 3) % 6]), orden: 'OD N°20 – 2026',
  });
}
let TURNO_N = TURNOS.length;
// Turnos por día simulados: diurnos de fin de semana (3 voluntarios) y especiales de fin de año.
const TURNOS_DIA = [];
for (let i = 0, d = '2026-10-03'; d <= '2026-11-29'; i++, d = D.addDays(d, i % 2 ? 1 : 6)) {
  TURNOS_DIA.push({ id: i + 1, fecha: d, tipo: 'Diurna', titulo: 'Turno fin de semana', nota: 'Ingreso 12:00 hasta 20:00 hrs', conductor: null, a_cargo: null,
    integrantes: [REF[i % 6], GRUPOS[i % 4][2][0], GRUPOS[(i + 1) % 4][2][1]].map(corto), orden: 'OD N°16 – 2026' });
}
[['2026-12-24', 'Nocturna', '228', null], ['2026-12-25', 'Diurna', '235', null], ['2026-12-31', 'Nocturna', '242', null], ['2027-01-01', 'Diurna', '249', '231']].forEach(([fecha, tipo, c, o], k) => {
  TURNOS_DIA.push({ id: 100 + k, fecha, tipo, titulo: 'Turno especial fin de año', nota: 'Ingreso 20:00 hrs; salida 12:00 hrs del día siguiente', conductor: corto(c), a_cargo: o ? corto(o) : null,
    integrantes: GRUPOS[k][2].concat(REF[k]).map(corto), orden: 'OD N°21 – 2026' });
});
let TURNO_DIA_N = 200;
// Pizarra de la guardia nocturna (como sql/pizarra_guardia.sql). El reloj del mock (15:42) muestra la noche de hoy.
// Televisor: PIN 1234; cualquier contraseña menos «mala» sirve. Quien usa el mock siempre puede asignar salidas.
const fila = (cama, usuario, tipo, reemplaza, carros, llamados, noche) => ({ cama, usuario, tipo, reemplaza, carros, llamados, noche: noche || D.HOY });
const PIZARRA = { aviso: 'Mantener orden y limpieza', codigo: '00000000-0000-4000-8000-0000000000aa', pin: '1234', camas: [
  fila(1, '226', null, null, ['HX-2'], ['Incendio', 'Rescate', 'Mat-Pel', 'Gas', 'Otros']), fila(3, '227', null, null, ['B-2', 'HX-2'], ['Incendio', 'Mat-Pel']),
  fila(5, '228', null, null, ['H-2'], ['Rescate']), fila(8, '244', 'apoyo', null, ['B-2'], ['Incendio'], D.addDays(D.HOY, -1)), fila(10, '231', 'reemplazo', '230', [], []),
] };
const personaDe = n => { const l = PERS().filter(p => plano(n).split(' ').every(w => plano(p[1]).split(' ').includes(w))); return l.length === 1 ? l[0][0] : null; };
const turnoPizarra = () => { const s = TURNOS.find(t => t.desde <= D.HOY && t.hasta >= D.HOY); return { oficial: s.oficial, grupo: Number(s.oficial.slice(-1)), responsable: s.responsable, responsable_clave: personaDe(s.responsable), orden: s.orden,
  personas: [s.responsable, ...s.integrantes, s.refuerzo_viernes].map(n => ({ nombre: n, clave: personaDe(n) })) }; };
const filaPizarra = (c, t) => ({ cama: c.cama, clave: c.usuario, nombre: nombre(c.usuario), estado: t.personas.some(p => p.clave === c.usuario) ? 'turno' : c.tipo || 'apoyo', reemplaza: c.reemplaza, reemplaza_nombre: c.reemplaza && nombre(c.reemplaza),
  carros: c.carros, llamados: c.llamados, anotado_en: c.noche + 'T20:10:00-03:00', noche: c.noche });
function pizarra() {
  const t = turnoPizarra(), mes = D.HOY.slice(0, 7), n = {};
  D.guardias.filter(g => g.tipo === 'Nocturna' && g.fecha.startsWith(mes)).forEach(g => new Set(g.integrantes.filter(i => i.de_turno).map(i => i.clave)).forEach(c => { n[c] = (n[c] || 0) + 1; }));
  return { fecha: D.HOY, mes, aviso: PIZARRA.aviso, turno: t, camas: PIZARRA.camas.slice().sort((a, b) => a.cama - b.cama).map(c => filaPizarra(c, t)),
    top_emergencias: ranking(mes + '-01', mes + '-30').top.slice(0, 3).map(x => ({ clave: x.clave, nombre: x.nombre, n: x.total, foto_url: null })),
    top_guardias: Object.keys(n).map(c => ({ clave: c, nombre: nombre(c), n: n[c], foto_url: null })).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre)).slice(0, 3) };
}
const malo = message => ({ __error: { message, code: 'P0001' } });


function handle(name, a) {
  a = a || {};
  switch (name) {
    case 'login':
      if (a.p_contrasena === 'mala') return { __error: { message: 'Usuario o contraseña incorrectos', code: 'P0001' } };
      return { token: '00000000-0000-4000-8000-000000000001' };
    case 'obtener_datos_iniciales':
      return {
        sesion: { nombre: nombre(ADMIN), permisos: 'Administrador de sistema', usuario: ADMIN },
        permisos_rol: { puede_ver: true, puede_agregar_eliminar_material: true, acceso_panel_usuarios: true, puede_editar_basico: true, puede_editar_bitacora: true, puede_cambiar_uid_maquina: true, puede_ver_contrasenas: true },
        inventario: D.inventario, categorias: D.categorias, cortinas: D.cortinas,
        posiciones: ['Superior', 'Media', 'Inferior', 'Puerta', 'Piso'], estados: ESTADOS, maquinas: D.MAQUINAS
      };
    case 'cerrar_sesion': return null;
    case 'pd_admin_menus_de': return { admin: true, menus: ['emergencias', 'guardias', 'auditoria', 'personal', 'estadisticas', 'preselecciones', 'cargos', 'roles'], permisos: PERMISOS };
    case 'pd_admin_roles': return { permisos: PERMISOS, roles: ROLES.map(r => ({ ...r, por_cargo: porCargo(r.rol).filter(u => !r.personas.includes(u)) })) };
    case 'pd_informe_plantillas': return (D.PLANTILLAS = D.PLANTILLAS || []).slice().sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
    case 'pd_informe_plantilla_guardar': {
      const l = D.PLANTILLAS = D.PLANTILLAS || [], nom = String(a.p_nombre || '').trim(), t = a.p_id == null ? null : l.find(x => x.id === a.p_id);
      const mal = !nom ? 'Escribe el nombre de la plantilla' : l.some(x => x.id !== a.p_id && x.nombre.toLowerCase() === nom.toLowerCase()) ? 'Ya existe una plantilla llamada «' + nom + '»' : a.p_id != null && !t ? 'La plantilla ya no existe' : t && !t.editable ? 'Solo quien creó la plantilla o el Administrador de sistema puede cambiarla' : '';
      if (mal) return { __error: { message: mal, code: 'P0001' } };
      if (t) { Object.assign(t, { nombre: nom, config: a.p_config }); return { ok: true, id: t.id }; }
      const id = Math.max(0, ...l.map(x => x.id)) + 1;
      l.push({ id, nombre: nom, config: a.p_config, autor: '225', autor_nombre: nombre('225'), actualizado_en: D.HOY + 'T15:42:00-03:00', editable: true });
      return { ok: true, id };
    }
    case 'pd_informe_plantilla_eliminar': { const l = D.PLANTILLAS = D.PLANTILLAS || [], i = l.findIndex(x => x.id === a.p_id); if (i < 0) return { __error: { message: 'La plantilla ya no existe', code: 'P0001' } }; l.splice(i, 1); return { ok: true }; }
    case 'pd_cargos': return { cargos: D.CARGOS.slice().sort((x, y) => x.orden - y.orden || x.clave.localeCompare(y.clave)), asignaciones: D.ASIGNACIONES.map(x => ({ desde_hora: '00:00', hasta_hora: null, ...x, nombre: nombre(x.usuario) })) };
    case 'pd_admin_cargo_guardar': {
      const clave = String(a.p_clave || '').trim(), nom = String(a.p_nombre || '').trim();
      if (!clave || !nom) return { __error: { message: 'Escribe la clave y el nombre del cargo', code: 'P0001' } };
      if (D.P[clave] && !D.CARGOS.some(c => c.clave === clave)) return { __error: { message: 'La clave ' + clave + ' ya es la clave de voluntario de ' + nombre(clave), code: 'P0001' } };
      if (clave !== a.p_clave_original && D.CARGOS.some(c => c.clave === clave)) return { __error: { message: 'Ya existe un cargo con la clave ' + clave, code: 'P0001' } };
      const c = a.p_clave_original ? D.CARGOS.find(x => x.clave === a.p_clave_original) : null;
      if (c) { D.ASIGNACIONES.forEach(x => { if (x.cargo === c.clave) x.cargo = clave; }); Object.assign(c, { clave, nombre: nom, orden: Number(a.p_orden) || 0, categoria: a.p_categoria || c.categoria, rol: a.p_rol || null }); }
      else D.CARGOS.push({ clave, nombre: nom, orden: Number(a.p_orden) || 0, categoria: a.p_categoria || 'operativo', rol: a.p_rol || null });
      return { ok: true, clave };
    }
    case 'pd_admin_cargo_eliminar': { const i = D.CARGOS.findIndex(c => c.clave === a.p_clave); if (i < 0) return { __error: { message: 'No existe el cargo', code: 'P0001' } }; D.CARGOS.splice(i, 1); for (let j = D.ASIGNACIONES.length - 1; j >= 0; j--) if (D.ASIGNACIONES[j].cargo === a.p_clave) D.ASIGNACIONES.splice(j, 1); return { ok: true }; }
    case 'pd_admin_asignacion_guardar': {
      if (!a.p_desde) return { __error: { message: 'Indica desde qué fecha tiene el cargo', code: 'P0001' } };
      const hasta = a.p_hasta || null, n = { cargo: a.p_cargo, usuario: a.p_usuario, desde: a.p_desde, hasta, desde_hora: a.p_desde_hora || '00:00', hasta_hora: (hasta && a.p_hasta_hora) || null };
      if (a.p_id == null && !hasta) D.ASIGNACIONES.forEach(x => { if (x.cargo === a.p_cargo && !x.hasta && iniCargo(x) < iniCargo(n)) cerrarCargo(x, n); });
      const choque = D.ASIGNACIONES.find(x => x.cargo === a.p_cargo && x.id !== a.p_id && iniCargo(x) < finCargo(n) && finCargo(x) > iniCargo(n));
      if (choque) return { __error: { message: 'Ese período se cruza con el de ' + nombre(choque.usuario), code: 'P0001' } };
      if (a.p_id != null) Object.assign(D.ASIGNACIONES.find(x => x.id === a.p_id), n);
      else D.ASIGNACIONES.push({ id: Math.max(0, ...D.ASIGNACIONES.map(x => x.id)) + 1, ...n });
      return { ok: true };
    }
    case 'pd_admin_periodo_guardar': {
      const hoy = D.HOY, lista = a.p_titulares || [], cs = lista.map(t => t.cargo);
      if (!a.p_desde || a.p_desde < hoy) return { __error: { message: 'El período debe empezar hoy o después', code: 'P0001' } };
      const n = { desde: a.p_desde, desde_hora: a.p_desde_hora || '00:00' }, corte = [iniCargo(n), hoy + 'T15:42'].sort()[0];
      for (let j = D.ASIGNACIONES.length - 1; j >= 0; j--) if (cs.includes(D.ASIGNACIONES[j].cargo) && iniCargo(D.ASIGNACIONES[j]) >= corte) D.ASIGNACIONES.splice(j, 1);
      D.ASIGNACIONES.forEach(x => { if (cs.includes(x.cargo) && finCargo(x) >= corte) cerrarCargo(x, n); });
      lista.filter(t => t.usuario).forEach(t => D.ASIGNACIONES.push({ id: Math.max(0, ...D.ASIGNACIONES.map(x => x.id)) + 1, cargo: t.cargo, usuario: t.usuario, ...n, hasta: a.p_hasta || null, hasta_hora: null }));
      return { ok: true };
    }
    case 'pd_admin_asignacion_eliminar': { const i = D.ASIGNACIONES.findIndex(x => x.id === a.p_id); if (i >= 0) D.ASIGNACIONES.splice(i, 1); return { ok: true }; }
    case 'pd_admin_guardar_rol': { const r = ROLES.find(x => x.rol === a.p_rol); if (!r) return { __error: { message: 'No existe el rol', code: 'P0001' } }; r.permisos = a.p_permisos || []; r.personas = a.p_personas || []; return { ok: true }; }
    case 'pd_preselecciones_listar':
      return PRESEL.filter(ps => !a.p_desde || ps.tramos.some(t => t.fin.slice(0, 10) >= a.p_desde)).map(presJson).reverse();
    case 'pd_preseleccion_guardar': {
      const d = a.p_datos || {};
      if (!String(d.motivo || '').trim()) return { __error: { message: 'Indica el motivo', code: 'P0001' } };
      let ps = d.id ? PRESEL.find(x => x.id === d.id) : null;
      if (!ps) { ps = { id: ++PRESEL_N, creado_por: ADMIN, creado_nombre: nombre(ADMIN), creado_en: D.HOY + 'T12:00:00-03:00' }; PRESEL.push(ps); }
      Object.assign(ps, { motivo: d.motivo.trim(), config: d.config || {}, personas: d.personas || [], tramos: d.tramos || [], actualizado_en: D.HOY + 'T12:00:00-03:00' });
      return presJson(ps);
    }
    case 'pd_preseleccion_eliminar': { const i = PRESEL.findIndex(x => x.id === a.p_id); const n = i >= 0 ? presJson(PRESEL[i]).partes : 0; if (i >= 0) PRESEL.splice(i, 1); return { ok: true, partes: n }; }
    case 'pd_preseleccionados_para': {
      if (!a.p_fecha) return [];
      const hi = a.p_hora_inicio || '00:00', ht = a.p_hora_termino || hi;
      const ini = a.p_fecha + 'T' + hi, fin = (ht < hi ? D.addDays(a.p_fecha, 1) : a.p_fecha) + 'T' + ht;
      const vistos = new Set(), res = [];
      PRESEL.filter(ps => presCruza(ps, ini, fin)).forEach(ps => ps.personas.forEach(c => { if (!vistos.has(c)) { vistos.add(c); res.push({ clave: c, nombre: nombre(c), categoria: P[c].cat, preseleccion_id: ps.id, motivo: ps.motivo }); } }));
      return res;
    }
    case 'pd_preseleccion_excluir': return { ok: true };
    case 'pd_directorio': return directorio();
    case 'pd_resumen_anual': return resumenAnual(Number(a.p_anio), a.p_clave);
    case 'pd_resumen_cia': return resumenCia(Number(a.p_anio));
    case 'pd_perfil': return perfil(a.p_desde, a.p_hasta);
    case 'pd_ranking_asistencia': return ranking(a.p_desde, a.p_hasta);
    case 'pd_emergencias_del_dia':
      return D.partes.filter(p => p.fecha_inicio === a.p_fecha).map(p => ({ parte_id: p.id, codigo: p.codigo, hora_inicio: p.hora_inicio.slice(0, 5), tipo_acto: p.tipo_acto, mando: p.mando_compania }));
    case 'pd_obtener_guardia': {
      const g = D.guardias.find(x => x.fecha === a.p_fecha && x.tipo === a.p_tipo);
      return g || null;
    }
    case 'pd_pizarra': return { ...pizarra(), mando: true };
    case 'pd_pizarra_tv': return a.p_codigo === PIZARRA.codigo ? pizarra() : malo('El PIN de la pizarra cambió');
    case 'pd_pizarra_tv_entrar': return a.p_pin === PIZARRA.pin ? { codigo: PIZARRA.codigo } : { error: 'PIN incorrecto' };
    case 'pd_pizarra_pin': return PIZARRA.pin;
    case 'pd_pizarra_aviso': PIZARRA.aviso = String(a.p_texto || '').trim(); return { ok: true };
    case 'pd_pizarra_asignar': {
      const c = PIZARRA.camas.find(x => x.usuario === a.p_clave);
      if (!c) return malo('Esa persona ya no está en la pizarra');
      c.carros = a.p_carros; c.llamados = a.p_llamados; return { ok: true };
    }
    case 'pd_pizarra_anotar': case 'pd_pizarra_salir': {
      const sesion = a.p_usuario == null && a.p_token !== PIZARRA.codigo, u = sesion ? ADMIN : String(a.p_usuario || '').trim(), c = PIZARRA.camas.find(x => x.cama === a.p_cama);
      if (a.p_contrasena === 'mala' || !D.P[u]) return malo('Usuario o contraseña incorrectos');
      if (name === 'pd_pizarra_salir') {
        if (!c) return malo('La cama ' + a.p_cama + ' ya está libre');
        if (c.usuario !== u) return malo('Esta cama es de ' + nombre(c.usuario) + '. Solo esa persona puede eliminarse.');
        PIZARRA.camas.splice(PIZARRA.camas.indexOf(c), 1); return { ok: true, nombre: nombre(u), cama: a.p_cama };
      }
      if (c) return malo('La cama ' + a.p_cama + ' ya la tiene ' + nombre(c.usuario));
      const t = turnoPizarra(), antes = PIZARRA.camas.find(x => x.usuario === u), deTurno = t.personas.some(p => p.clave === u);
      const tipo = deTurno ? null : a.p_tipo || (antes && antes.tipo) || null;
      if (!deTurno && !tipo) return { falta_tipo: true, nombre: nombre(u), reemplazables: t.personas.filter(p => p.clave && !PIZARRA.camas.some(x => x.usuario === p.clave || x.reemplaza === p.clave)) };
      if (antes) { antes.cama = a.p_cama; } else PIZARRA.camas.push(fila(a.p_cama, u, tipo, tipo === 'reemplazo' ? a.p_reemplaza : null, [], []));
      return { ok: true, nombre: nombre(u), cama: a.p_cama, cambio: !!antes };
    }
    case 'pd_pizarra_de_noche': { const p = pizarra(); return { responsable_clave: p.turno.responsable_clave, personas: a.p_fecha === D.HOY ? p.camas : [] }; }
    case 'pd_sugerencia_guardia': {
      const anterior = D.guardias.filter(x => x.tipo === a.p_tipo && x.fecha < a.p_fecha && x.fecha >= D.addDays(a.p_fecha, -31)).sort((x, y) => (x.fecha < y.fecha ? 1 : -1))[0] || null;
      const d = TURNOS_DIA.find(t => t.fecha === a.p_fecha && t.tipo === a.p_tipo);
      const s = a.p_tipo === 'Nocturna' && TURNOS.find(t => t.desde <= a.p_fecha && t.hasta >= a.p_fecha);
      const dow = new Date(a.p_fecha + 'T12:00:00Z').getUTCDay();
      const turno = d ? { titulo: d.titulo, conductor: d.conductor, personas: [d.a_cargo, ...d.integrantes].filter(Boolean) }
        : s ? { titulo: 'Turno de la semana', conductor: null, personas: [s.responsable, ...s.integrantes, dow === 5 ? s.refuerzo_viernes : dow === 6 ? s.refuerzo_sabado : null].filter(Boolean) } : null;
      return { anterior, turno };
    }
    case 'obtener_todas_las_bitacoras':
      return D.bitacoras.filter(b => (!a.p_maquina || b.maquina === a.p_maquina) && (!a.p_fecha_inicio || b.fecha_registro >= a.p_fecha_inicio) && (!a.p_fecha_fin || b.fecha_registro <= a.p_fecha_fin));
    case 'obtener_historial_bitacora': {
      const it = D.inventario.find(i => i.uid_inventario === a.p_uid) || D.inventario[0];
      const base = D.bitacoras.slice(0, 4).map((b, i) => ({ ...b, uid_inventario: it.uid_inventario, nombre_material: it.nombre, ubicacion_actual: it.maquina + ' ' + it.cortina, nivel_carga: it.requiere_carga ? String([100, 85, 60, 100][i]) : null }));
      return base;
    }
    case 'listar_usuarios': return usuarios();
    case 'pd_admin_baja': {
      const c = D.CARGOS.find(x => D.ASIGNACIONES.some(y => y.cargo === x.clave && y.usuario === a.p_usuario && finCargo(y) > D.HOY + 'T15:42'));
      const mal = a.p_usuario === ADMIN ? 'No puedes darte de baja a ti' : a.p_baja && c ? 'Tiene el cargo ' + c.nombre + ' (' + c.clave + '). Cambia primero a su titular en Personal › Cargos.' : '';
      if (mal) return { __error: { message: mal, code: 'P0001' } };
      if (a.p_baja) BAJAS[a.p_usuario] = D.HOY + 'T15:42:00-03:00'; else delete BAJAS[a.p_usuario];
      return { ok: true, usuario: a.p_usuario, de_baja: a.p_baja, turnos: 0 };
    }
    case 'pd_set_conductor_rentado': {
      if (a.p_usuario !== D.RENTADO.clave) return { __error: { message: 'En el mock solo se puede marcar a ' + D.RENTADO.nombre } };
      D.RENTADO.rentado = !!a.p_rentado; return { ok: true, usuario: a.p_usuario, conductor_rentado: !!a.p_rentado };
    }
    case 'obtener_auditoria_sistema': return D.auditoriaSistema;
    case 'pd_admin_emergencias': {
      const t = plano(a.p_texto); const pr = a.p_pruebas || 'reales';
      return D.partes.filter(p => (pr === 'todas' || (pr === 'pruebas') === p.es_prueba) && (!a.p_desde || p.fecha_inicio >= a.p_desde) && (!a.p_hasta || p.fecha_inicio <= a.p_hasta) &&
        (!t || [p.codigo, p.direccion, p.tipo_acto, p.reportado_por_nombre].some(x => plano(x).includes(t))))
        .slice().reverse().map(p => ({ ...sinInterno(p), unidades: D.unidades.filter(u => u.parte_id === p.id), asistentes: D.asistencia.filter(s => s.parte_id === p.id) }));
    }
    case 'pd_admin_guardias':
      return D.guardias.filter(g => (!a.p_desde || g.fecha >= a.p_desde) && (!a.p_hasta || g.fecha <= a.p_hasta)).slice().reverse();
    case 'pd_admin_auditoria':
      return D.auditoriaPd.filter(x => (!a.p_entidad || x.entidad === a.p_entidad) && (!a.p_texto || [x.nombre, x.clave, x.referencia].some(v => plano(v).includes(plano(a.p_texto)))));
    case 'pd_admin_menus_usuarios': return D.adminMenus;
    case 'pd_admin_stats_datos': return statsDatos();
    case 'pd_admin_obtener_parte': case 'pd_stats_ver_parte': return fichaParte(a.p_id);
    case 'pd_payload_pdf': return payloadPdf(a.p_id);
    case 'pd_guardar_emergencia': return { id: D.partes[D.partes.length - 1].id, codigo: '2026-' + String(D.partes.filter(p => p.anio === 2026).length + 1).padStart(3, '0') };
    case 'pd_guardar_guardia': return { id: 999, uid: 'G-20261127-D', version: 3 };
    case 'pd_admin_editar_guardia': {
      const g = D.guardias.find(x => x.id === a.p_id); const d = a.p_datos || {};
      if (!g) return { __error: { message: 'CONFLICTO: la guardia ya no existe, vuelve a cargar los datos' } };
      if (String(g.version) !== String(d.versionBase)) return { __error: { message: 'CONFLICTO: la guardia fue modificada por otra persona' } };
      if (D.guardias.some(x => x.id !== g.id && x.fecha === d.fecha && x.tipo === d.tipo)) return { __error: { message: 'Ya existe una guardia ' + d.tipo.toLowerCase() + ' el ' + d.fecha.split('-').reverse().join('-') + '. Ábrela y edítala ahí.' } };
      const nombreDe = c => (D.guardias.flatMap(x => x.integrantes).find(i => i.clave === c) || {}).nombre || c;
      Object.assign(g, {
        fecha: d.fecha, tipo: d.tipo, uid: 'G-' + d.fecha.replace(/-/g, '') + '-' + d.tipo[0], version: g.version + 1, observaciones: d.observaciones || '', hora_ingreso: d.horaIngreso || null, hora_egreso: d.horaEgreso || null,
        integrantes: (d.integrantes || []).map(i => ({ clave: i.clave, nombre: nombreDe(i.clave), pieza: i.pieza || null, cama: i.cama || null, observacion: i.observacion || null, de_turno: i.deTurno !== false, es_jefe: !!i.esJefe, es_conductor: !!i.esConductor })),
        emergencias: (d.parteIds || []).map(Number).map(id => ({ parte_id: id, codigo: (D.partes.find(p => p.id === id) || {}).codigo || String(id) }))
      });
      D.guardias.sort((x, y) => (x.fecha + x.tipo < y.fecha + y.tipo ? -1 : 1));
      return { id: g.id, uid: g.uid, version: g.version };
    }
    case 'pd_admin_turnos':
      return TURNOS.filter(t => (!a.p_desde || t.hasta >= a.p_desde) && (!a.p_hasta || t.desde <= a.p_hasta)).sort((x, y) => (x.desde < y.desde ? -1 : 1));
    case 'pd_admin_guardar_turno': {
      const d = a.p_datos || {}, id = d.id ? Number(d.id) : null, limpio = v => (v == null ? '' : String(v).trim()) || null;
      if (!d.desde || !d.hasta || d.hasta < d.desde) return { __error: { message: 'Revisa las fechas del turno' } };
      if (!limpio(d.responsable)) return { __error: { message: 'Falta el responsable del turno' } };
      if (TURNOS.some(t => t.id !== id && t.desde <= d.hasta && t.hasta >= d.desde)) return { __error: { message: 'Esas fechas se cruzan con otro turno ya cargado' } };
      const t = {
        id: id || ++TURNO_N, desde: d.desde, hasta: d.hasta, oficial: limpio(d.oficial), responsable: limpio(d.responsable),
        integrantes: (d.integrantes || []).map(x => String(x).trim()).filter(Boolean), refuerzo_viernes: limpio(d.refuerzo_viernes), refuerzo_sabado: limpio(d.refuerzo_sabado), orden: limpio(d.orden),
      };
      const k = TURNOS.findIndex(x => x.id === id);
      if (id && k < 0) return { __error: { message: 'El turno ya no existe, vuelve a cargar los datos' } };
      if (k >= 0) TURNOS[k] = t; else TURNOS.push(t);
      return t;
    }
    case 'pd_admin_eliminar_turno': {
      const k = TURNOS.findIndex(x => x.id === a.p_id);
      if (k < 0) return { __error: { message: 'El turno ya no existe, vuelve a cargar los datos' } };
      TURNOS.splice(k, 1); return { ok: true };
    }
    case 'pd_admin_turnos_dia':
      return TURNOS_DIA.filter(t => (!a.p_desde || t.fecha >= a.p_desde) && (!a.p_hasta || t.fecha <= a.p_hasta)).sort((x, y) => (x.fecha + x.tipo < y.fecha + y.tipo ? -1 : 1));
    case 'pd_admin_guardar_turno_dia': {
      const d = a.p_datos || {}, id = d.id ? Number(d.id) : null, limpio = v => (v == null ? '' : String(v).trim()) || null;
      if (!d.fecha) return { __error: { message: 'Falta la fecha del turno' } };
      if (!limpio(d.titulo)) return { __error: { message: 'Falta el nombre del turno' } };
      if (TURNOS_DIA.some(t => t.id !== id && t.fecha === d.fecha && t.tipo === d.tipo)) return { __error: { message: 'Ya hay un turno ' + String(d.tipo).toLowerCase() + ' cargado ese día' } };
      const t = { id: id || ++TURNO_DIA_N, fecha: d.fecha, tipo: d.tipo, titulo: limpio(d.titulo), nota: limpio(d.nota), conductor: limpio(d.conductor), a_cargo: limpio(d.a_cargo),
        integrantes: (d.integrantes || []).map(x => String(x).trim()).filter(Boolean), orden: limpio(d.orden) };
      const k = TURNOS_DIA.findIndex(x => x.id === id);
      if (id && k < 0) return { __error: { message: 'El turno ya no existe, vuelve a cargar los datos' } };
      if (k >= 0) TURNOS_DIA[k] = t; else TURNOS_DIA.push(t);
      return t;
    }
    case 'pd_admin_eliminar_turno_dia': {
      const k = TURNOS_DIA.findIndex(x => x.id === a.p_id);
      if (k < 0) return { __error: { message: 'El turno ya no existe, vuelve a cargar los datos' } };
      TURNOS_DIA.splice(k, 1); return { ok: true };
    }
    case 'pd_actualizar_pdf': case 'registrar_bitacora': return { ok: true };
    // Invitaciones personales (simuladas en memoria). Código especial «VENCIDA» para probar el error.
    case 'pd_admin_crear_invitaciones': {
      const exp = new Date(Date.parse(D.HOY + 'T15:42:00-03:00') + (a.p_dias || 7) * 864e5).toISOString();
      return (a.p_usuarios || []).map((u) => {
        const codigo = ('MOCK' + String(u).replace(/[^A-Z0-9]/gi, '').toUpperCase() + 'N' + String(++INV_N).padStart(4, '0') + 'ABCDEFGH').slice(0, 16);
        INV[codigo] = { usuario: u, expira_en: exp, usado: false };
        return { usuario: u, nombre: nombre(u), codigo, expira_en: exp };
      });
    }
    case 'pd_admin_invitaciones': {
      const r = { '226': { creado_en: '2026-11-20T10:00:00-03:00', expira_en: '2026-11-27T10:00:00-03:00', usado_en: '2026-11-21T19:30:00-03:00', estado: 'usada' } };
      Object.values(INV).forEach((v) => { r[v.usuario] = { creado_en: D.HOY, expira_en: v.expira_en, usado_en: v.usado ? D.HOY : null, estado: v.usado ? 'usada' : 'pendiente' }; });
      return r;
    }
    case 'pd_invitacion_info': case 'pd_activar_cuenta': {
      const c = String(a.p_codigo || '').trim().toUpperCase();
      const inv = INV[c] || (c.startsWith('MOCK') ? (INV[c] = { usuario: '227', expira_en: '2026-12-04T15:42:00-03:00', usado: false }) : null);
      if (!inv || inv.usado) return { __error: { message: 'Esta invitación no es válida, ya se usó o venció. Pide una nueva al administrador.', code: 'P0001' } };
      if (name === 'pd_invitacion_info') return { usuario: inv.usuario, nombre: nombre(inv.usuario), expira_en: inv.expira_en };
      if (!a.p_contrasena || a.p_contrasena.length < 8) return { __error: { message: 'La contraseña debe tener al menos 8 caracteres.', code: 'P0001' } };
      inv.usado = true;
      return { token: '00000000-0000-4000-8000-000000000002', nombre: nombre(inv.usuario), permisos: 'Voluntario' };
    }
    default: return null;
  }
}
module.exports = { handle, opts };
