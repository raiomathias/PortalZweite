// Datos simulados (inventados) para la 2ª Compañía de Bomberos "Germania" de Puerto Montt.
// Determinístico (RNG con semilla). Nada de esto proviene de una base real.
'use strict';

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const R = rng(20261127);
const pick = a => a[Math.floor(R() * a.length)];
const randInt = (a, b) => a + Math.floor(R() * (b - a + 1));
const pad = n => String(n).padStart(2, '0');
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

const HOY = '2026-11-27';

// ───────── Personas ─────────
// [clave, nombre, categoria, permisos, es_conductor, es_encargado, actividad(0-1)]
const PERSONAS = [
  ['211', 'Ricardo Schwerter Oyarzún', 'honorarios', 'Oficial', false, false, 0.25],
  ['213-I', 'Hernán Klein Barrientos', 'honorarios', 'Voluntario', false, false, 0.15],
  ['215', 'Jorge Hoffmann Vera', 'honorarios', 'Voluntario', true, false, 0.30],
  ['218', 'Luis Alberto Werner Soto', 'honorarios', 'Voluntario', false, false, 0.12],
  ['219', 'Patricio Müller Cárcamo', 'honorarios', 'Oficial', true, false, 0.35],
  ['221', 'Eduardo Kusch Almonacid', 'honorarios', 'Voluntario', false, false, 0.10],
  ['222-I', 'Sergio Bachmann Ruiz', 'honorarios', 'Voluntario', false, false, 0.08],
  ['225', 'Matías Schwerter Paredes', 'activos', 'Administrador de sistema', true, true, 0.80],
  ['226', 'Felipe Andrade Gallardo', 'activos', 'Oficial', true, false, 0.70],
  ['227', 'Camila Rosas Bórquez', 'activos', 'Voluntario', false, false, 0.62],
  ['228', 'Diego Vargas Mansilla', 'activos', 'Voluntario', true, false, 0.66],
  ['229', 'Sebastián Fuchslocher Díaz', 'activos', 'Encargado de material menor', false, true, 0.55],
  ['230', 'Valentina Ojeda Navarro', 'activos', 'Voluntario', false, false, 0.58],
  ['231', 'Ignacio Grob Muñoz', 'activos', 'Oficial', true, false, 0.60],
  ['232', 'Tomás Alvarado Uribe', 'activos', 'Voluntario', false, false, 0.45],
  ['233', 'Francisca Neumann Pérez', 'activos', 'Voluntario', false, false, 0.52],
  ['235', 'Cristóbal Santana Leiva', 'activos', 'Voluntario', true, false, 0.48],
  ['236', 'Javiera Mancilla Torres', 'activos', 'Voluntario', false, false, 0.40],
  ['237', 'Benjamín Kauak Hernández', 'activos', 'Voluntario', false, false, 0.43],
  ['239', 'Nicolás Riquelme Ampuero', 'activos', 'Oficial', true, false, 0.57],
  ['240', 'Martín Haase Velásquez', 'activos', 'Voluntario', false, false, 0.38],
  ['241', 'Fernanda Igor Cárdenas', 'activos', 'Voluntario', false, false, 0.35],
  ['242', 'Rodrigo Winkler Silva', 'activos', 'Voluntario', true, false, 0.50],
  ['243', 'Catalina Barría Oyarzo', 'activos', 'Voluntario', false, false, 0.33],
  ['244', 'Andrés Bittner Saldivia', 'activos', 'Encargado de material menor', true, true, 0.47],
  ['245', 'Joaquín Pinto Alarcón', 'activos', 'Voluntario', false, false, 0.30],
  ['246', 'Constanza Vidal Ritter', 'activos', 'Voluntario', false, false, 0.28],
  ['247', 'Gonzalo Ebner Montiel', 'activos', 'Voluntario', false, false, 0.26],
  ['248', 'Daniela Raddatz Guerrero', 'activos', 'Voluntario', false, false, 0.22],
  ['249', 'Pablo Schilling Contreras', 'activos', 'Voluntario', true, false, 0.36],
  ['250', 'Antonia Kroll Vásquez', 'activos', 'Voluntario', false, false, 0.20],
  ['234-B', 'Mauricio Cortés Llanquimán', 'confederados', 'Voluntario', false, false, 0.14],
  ['236-B', 'Esteban Paillacar Ruiz', 'confederados', 'Voluntario', false, false, 0.11],
  ['238-B', 'Carolina Aguilar Mella', 'confederados', 'Voluntario', false, false, 0.09],
  ['Asp-1', 'Vicente Lehmann Ortiz', 'aspirantes', 'Aspirante', false, false, 0.40],
  ['Asp-2', 'Isidora Thiele Cárcamo', 'aspirantes', 'Aspirante', false, false, 0.34],
  ['Asp-3', 'Agustín Ruiz-Tagle Burgos', 'aspirantes', 'Aspirante', false, false, 0.25],
  ['Asp-4', 'Emilia Gebauer Sandoval', 'aspirantes', 'Aspirante', false, false, 0.18],
  ['251', 'Héctor Schnettler Mora', 'activos', 'Voluntario', false, false, 0.05], // casi inactivo
  ['252', 'Rocío Mansilla Hube', 'activos', 'Voluntario', false, false, 0.15],
];
const ADMIN = '225';
const P = {}; PERSONAS.forEach(p => { P[p[0]] = { clave: p[0], nombre: p[1], cat: p[2], perm: p[3], cond: p[4], enc: p[5], act: p[6] }; });
const nombre = c => (P[c] ? P[c].nombre : c);
// Conductor rentado (contratado, no voluntario): sin lista; solo figura como conductor. Fuera de PERSONAS para no alterar los datos aleatorios.
const RENTADO = { clave: '262', nombre: 'Óscar Vidal Muñoz', cat: 'activos', perm: 'Voluntario', cond: true, enc: false, act: 0 };
P[RENTADO.clave] = RENTADO;

// ───────── Partes de emergencia ─────────
const ACTOS = [
  ['10-0-1', 6], ['10-0-2', 5], ['10-1-1', 4], ['10-2-1 Desechos', 10], ['10-2-1', 6], ['10-3-2', 6], ['10-3-1', 3],
  ['10-4-1', 9], ['10-4-2', 3], ['10-5-1', 2], ['10-6-1', 4], ['10-7', 5], ['10-9', 6], ['10-12', 3], ['Citación', 4], ['6-11', 2]
];
const actoPeso = ACTOS.reduce((s, a) => s + a[1], 0);
function actoAleatorio(mes) {
  // en verano (dic-mar) más incendios forestales/desechos
  if ((mes === 12 || mes <= 3) && R() < 0.25) return pick(['10-2-1 Desechos', '10-2-1', '10-2-1 Pastizal']);
  let r = R() * actoPeso; for (const a of ACTOS) { r -= a[1]; if (r <= 0) return a[0]; } return '10-9';
}
const CALLES = [
  'Av. Diego Portales 1250', 'Urmeneta 480', 'Av. Presidente Ibáñez 600', 'Pasaje Los Aromos 1234, Población Mirasol', 'Av. Angelmó 2100',
  'Camino a Chinquihue km 4', 'Av. Los Notros 345, Alerce', 'Benavente 550', 'Av. Juan Soler Manfredini 11', 'Ruta 5 Sur km 1020',
  'Av. Austral 3000, Cardonal', 'Guillermo Gallardo 210', 'Volcán Osorno 120, Población Lintz', 'Av. Salvador Allende 1789', 'Egaña 76',
  'Av. Parque Industrial 2400', 'Seminario 290', 'Av. Capitán Ávalos 6130', 'Pasaje Calbuco 88, Valle Volcanes', 'Av. La Cruz 1460',
  'Anfión Muñoz 120', 'Av. Vicente Pérez Rosales 1550', 'Los Pinos 455, Pelluco', 'Bernardo Philippi 890', 'Av. Séptimo de Línea 1780',
  'Copiapó 333', 'Camino Lagunitas km 2', 'Av. Cardonal 1960', 'San Martín 205', 'Av. Huelmo 3200'
];
const MAQ_CONC = ['B-1', 'B-3', 'B-4', 'R-1', 'M-6', 'H-5', 'BX-1', 'Q-3', 'K-1', 'Z-6'];
const MANDOS_CBPM = ['C-1', 'C-2', 'C-3', 'I-21', 'I-31', 'K-2', '2-1'];
const MAT_MENOR = ['Manguera 52 mm x2', 'Manguera 70 mm x3', 'Pitón Elkhart x1', 'Hacha x1', 'Halligan x1', 'ERA x4', 'Cámara térmica x1', 'Escala 2 cuerpos x1', 'Linterna x3', 'Extintor PQS x1', 'Motosierra x1', 'Batefuegos x4', 'Mochila forestal x2', 'Cizalla hidráulica x1'];
const OBS = [
  'Incendio en vivienda de dos pisos, fuego controlado en primer piso. Se ventila estructura.',
  'Quema de desechos en sitio eriazo, sin propagación. Se extingue con agua de estanque.',
  'Colisión de dos vehículos menores, un lesionado trasladado por SAMU.',
  'Fuga de gas licuado en cilindro de 45 kg, se corta suministro y se ventila.',
  'Árbol caído sobre tendido eléctrico, se aísla zona hasta llegada de SAESA.',
  'Rescate de persona atrapada en ascensor, sin lesionados.',
  'Apoyo a 1ª Compañía en incendio de bodega.',
  'Alarma de humo activada por cocina, sin incendio.',
  'Inundación en subterráneo por rotura de matriz.',
  'Citación a ejercicio de compañía con material mayor.'
];

const partes = [], unidades = [], asistencia = [];
let id = 1000, idU = 1, idA = 1;
const contador = {};
const pruebasMarcadas = new Set();
for (let f = '2025-12-01'; f <= HOY; f = addDays(f, 1)) {
  const mes = +f.slice(5, 7);
  const base = (mes === 1 || mes === 2) ? 0.75 : (mes === 7 || mes === 8 ? 0.55 : 0.5);
  let n = 0; let r = R(); if (r < base) n++; if (R() < base * 0.25) n++; if (R() < 0.04) n++;
  if (f === HOY) n = 2;
  for (let k = 0; k < n; k++) {
    const anio = +f.slice(0, 4); contador[anio] = (contador[anio] || (anio === 2025 ? 196 : 0)) + 1;
    const num = contador[anio];
    id++;
    const acto = actoAleatorio(mes);
    const h = R() < 0.6 ? randInt(8, 22) : randInt(0, 23);
    const hi = pad(h) + ':' + pad(randInt(0, 59));
    const durMin = acto === 'Citación' ? randInt(90, 180) : randInt(25, 190);
    const tMin = (h * 60 + +hi.slice(3) + durMin) % 1440;
    const ht = pad(Math.floor(tMin / 60)) + ':' + pad(tMin % 60);
    const cMin = (tMin + randInt(15, 60)) % 1440; const hc = pad(Math.floor(cMin / 60)) + ':' + pad(cMin % 60);
    const mm = ['B-2']; if (R() < 0.45) mm.push('HX-2'); if (R() < 0.25) mm.push('H-2');
    if (acto.startsWith('10-4') && !mm.includes('H-2') && R() < 0.5) mm.push('H-2');
    if (R() < 0.12) mm.splice(0, 1, 'HX-2');
    const material = Array.from(new Set(mm));
    // asistencia ponderada
    const asis = [];
    PERSONAS.forEach(p => { if (R() < p[6] * 0.55 + (acto === 'Citación' ? 0.3 : 0)) asis.push(p[0]); });
    if (asis.length < 4) ['225', '226', '228', '231'].forEach(c => { if (!asis.includes(c)) asis.push(c); });
    const mando = pick(asis.filter(c => P[c].perm === 'Oficial' || c === '225') .concat(['225']));
    const reporta = pick(['225', '226', '231', '239', '228', '229']);
    const esExcel = f >= '2026-01-01' && f <= '2026-04-30';
    const esPrueba = (f === '2026-05-04' || f === '2026-05-05' || f === '2026-09-14') && k === 0;
    const estadoPdf = esExcel ? null : (R() < 0.06 ? 'error' : 'ok');
    const parte = {
      id, codigo: esPrueba ? 'PRUEBA-' + num : anio + '-' + String(num).padStart(3, '0'), anio, numero: num, es_prueba: esPrueba,
      reportado_por: reporta, reportado_por_nombre: nombre(reporta),
      fecha_inicio: f, hora_inicio: hi + ':00', hora_termino: ht + ':00', hora_cierre: hc + ':00',
      mando_cbpm: pick(MANDOS_CBPM), mando_compania: mando,
      maquinas_concurrentes: R() < 0.5 ? [pick(MAQ_CONC), pick(MAQ_CONC)].filter((v, i, a) => a.indexOf(v) === i).join(', ') : null,
      tipo_acto: acto, direccion: pick(CALLES), ciudad: R() < 0.9 ? 'Puerto Montt' : 'Alerce',
      propietario_rut: R() < 0.6 ? pick(['Juan Pérez Soto 11.111.111-1', 'María González Ruiz 22.222.222-2', 'Inmobiliaria Sur Ltda. 76.000.000-0', 'Pedro Cárcamo Vera 13.131.313-3']) : null,
      encargado_rut: R() < 0.3 ? 'Rosa Almonacid Díaz 14.141.414-4' : null,
      contacto: R() < 0.6 ? '+56 9 ' + randInt(5000, 9999) + ' ' + randInt(1000, 9999) : null,
      observaciones_antecedentes: pick(OBS),
      material_mayor: material, bomba_interna: material.filter(m => m !== 'H-2' && R() < 0.4),
      observaciones_material_mayor: R() < 0.3 ? 'Sin novedades en material mayor.' : null,
      pdf_estado: estadoPdf,
      pdf_url: estadoPdf === 'ok' ? 'https://drive.google.com/file/d/mock-' + id + '/view' : null,
      slides_url: estadoPdf === 'ok' ? 'https://docs.google.com/presentation/d/mock-' + id + '/edit' : null,
      pdf_error: estadoPdf === 'error' ? 'Apps Script: Exceeded maximum execution time' : null,
      creado_en: f + 'T' + hc + ':12.000-03:00',
      legacy: esExcel ? { origen: 'excel_2026', fila: num + 3, hoja: 'Partes 2026' } : null,
      _asis: asis
    };
    partes.push(parte);
    material.forEach(u => {
      const conductores = PERSONAS.filter(p => p[4] && asis.includes(p[0])).map(p => p[0]);
      const km = randInt(48000, 91000);
      unidades.push({ id: idU++, parte_id: id, unidad: u, conductor: conductores.length ? pick(conductores) : pick(['225', '226', '228']), km_salida: String(km), km_regreso: String(km + randInt(3, 28)), bomba_interna: parte.bomba_interna.includes(u), material_menor: [pick(MAT_MENOR), pick(MAT_MENOR)].join(', ') });
    });
    // «Cubrió cuartel»: ~1 de cada 6 asistentes de partes registrados en la app (sin usar rand(), para no alterar el resto de los datos).
    const enCuartel = (c, i) => !(parte.legacy && parte.legacy.origen === 'excel_2026') && (id * 7 + i * 3) % 6 === 0;
    asis.forEach((c, i) => asistencia.push({ id: idA++, parte_id: id, clave: c, nombre: nombre(c), categoria: P[c].cat, cuartel: enCuartel(c, i) }));
  }
}

// El conductor rentado maneja de lunes a viernes, 08:00–20:00: 1 de cada 3 salidas en ese horario de los partes registrados en la app (sin rand()).
partes.forEach(p => {
  const dow = new Date(p.fecha_inicio + 'T12:00:00Z').getUTCDay(), h = Number(p.hora_inicio.slice(0, 2));
  if (dow < 1 || dow > 5 || h < 8 || h >= 20 || (p.legacy && p.legacy.origen === 'excel_2026')) return;
  unidades.filter(u => u.parte_id === p.id).forEach(u => { if (u.id % 3 === 0) u.conductor = RENTADO.clave; });
});

// Claves radiales de cargos: Capitán 42 (otra persona hasta mayo de 2026) y Teniente 4° 204. En los partes de quien tiene
// el cargo, la mitad del mando y de las salidas como conductor quedan con la clave del cargo (sin rand()).
const CARGOS = [{ clave: '42', nombre: 'Capitán', orden: 1, categoria: 'operativo' }, { clave: '204', nombre: 'Teniente 4°', orden: 5, categoria: 'operativo' }];
const ASIGNACIONES = [
  { id: 1, cargo: '42', usuario: '211', desde: '2025-01-01', hasta: '2026-05-31' },
  { id: 2, cargo: '42', usuario: '225', desde: '2026-06-01', hasta: null },
  { id: 3, cargo: '204', usuario: '226', desde: '2026-01-01', hasta: null },
];
const cargoDe = (u, f) => (ASIGNACIONES.find(a => a.usuario === u && a.desde <= f && (!a.hasta || a.hasta >= f)) || {}).cargo;
partes.forEach(p => {
  const cm = cargoDe(p.mando_compania, p.fecha_inicio);
  if (cm && p.id % 2 === 0) p.mando_compania = cm;
  unidades.filter(u => u.parte_id === p.id).forEach(u => { const cc = cargoDe(u.conductor, p.fecha_inicio); if (cc && u.id % 2 === 1) u.conductor = cc; });
});

// ───────── Guardias (6 meses) ─────────
const guardias = [];
let gid = 500;
for (let f = '2026-05-28'; f <= HOY; f = addDays(f, 1)) {
  const dow = new Date(f + 'T12:00:00Z').getUTCDay();
  const tipos = [];
  if (dow === 0 || dow === 6 || R() < 0.15) tipos.push('Diurna');
  if (R() > 0.06 || f === HOY) tipos.push('Nocturna');
  if (f === HOY && !tipos.includes('Diurna')) tipos.unshift('Diurna');
  tipos.forEach(t => {
    gid++;
    const pool = PERSONAS.filter(p => p[2] !== 'honorarios' || R() < 0.3).map(p => p[0]);
    const n = randInt(4, 8); const sel = [];
    while (sel.length < n) { const c = pick(pool); if (!sel.includes(c) && R() < P[c].act + 0.2) sel.push(c); }
    const conds = sel.filter(c => P[c].cond);
    const jefe = sel.find(c => P[c].perm === 'Oficial' || c === '225') || sel[0];
    const cond = conds.find(c => c !== jefe) || conds[0] || sel[1];
    const integrantes = sel.map((c, i) => {
      const r = R();
      const deTurno = c === jefe || c === cond || r > 0.18;
      return {
        clave: c, nombre: nombre(c), pieza: String(randInt(1, 3)), cama: String(randInt(1, 4)),
        observacion: deTurno ? (R() < 0.1 ? 'Atraso ' + (5 + (gid * 7 + i * 13) % 46) + ' min' : '') : (r < 0.08 ? 'Justificado' : r < 0.13 ? 'Falla' : ''),
        de_turno: deTurno, es_jefe: c === jefe, es_conductor: c === cond
      };
    });
    const ems = partes.filter(p => p.fecha_inicio === f && (t === 'Nocturna' ? (p.hora_inicio >= '20' || p.hora_inicio < '08') : (p.hora_inicio >= '08' && p.hora_inicio < '20'))).map(p => ({ parte_id: p.id, codigo: p.codigo }));
    guardias.push({
      id: gid, uid: 'G-' + f.replace(/-/g, '') + '-' + (t === 'Diurna' ? 'D' : 'N'), fecha: f, tipo: t,
      version: R() < 0.2 ? 2 : 1,
      creado_por: f < '2026-07-01' ? 'Importación Excel' : nombre(jefe),
      observaciones: R() < 0.2 ? 'Se revisa nivel de combustible B-2 y carga de radios.' : '',
      integrantes, emergencias: ems
    });
  });
}

// ───────── Inventario ─────────
const MAQUINAS = ['B-2', 'HX-2', 'H-2'];
const CORTINAS = ['Cabina', 'Techo', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'GR'];
const CAT_ITEMS = {
  'Mangueras': [['Manguera 52 mm 15 m', 'Armtex', 'Superflex'], ['Manguera 70 mm 15 m', 'Armtex', 'Superflex 70'], ['Manguera 38 mm forestal', 'Mercedes Textiles', 'Forestry'], ['Manguera de aspiración 110 mm', 'Kochek', 'PVC-110']],
  'Pitones y gemelos': [['Pitón Elkhart Chief', 'Elkhart Brass', 'Chief 4000'], ['Pitón Akron Turbojet', 'Akron Brass', 'Turbojet 1720'], ['Gemelo 70/52', 'Storz', 'G-7052'], ['Trifurca 70/52', 'Storz', 'T-70']],
  'Equipos de respiración (ERA)': [['ERA completo', 'MSA', 'G1'], ['Cilindro de aire 6,8 L', 'MSA', 'Carbono 4500'], ['Máscara facial', 'MSA', 'G1 Facepiece']],
  'Herramientas de forzamiento': [['Halligan', 'Fire Hooks', 'Pro Bar'], ['Hacha de bombero', 'Council Tool', 'Pick Head 6 lb'], ['Napoleón 36"', 'Bahco', '4559-36'], ['Combo 10 lb', 'Truper', 'MD-10']],
  'Iluminación y energía': [['Linterna de casco', 'Streamlight', 'Vantage II'], ['Foco LED portátil', 'Streamlight', 'Fire Vulcan'], ['Generador eléctrico', 'Honda', 'EU22i'], ['Torre de iluminación', 'Nightstick', 'XPR-5582']],
  'Rescate': [['Cizalla hidráulica', 'Holmatro', 'CU 4050'], ['Separador hidráulico', 'Holmatro', 'SP 4260'], ['Cojín de levante', 'Vetter', 'V12'], ['Cuerda estática 11 mm 50 m', 'Petzl', 'Axis']],
  'Comunicaciones': [['Radio portátil', 'Motorola', 'DEP 450'], ['Radio móvil', 'Motorola', 'DEM 500']],
  'Primeros auxilios': [['Botiquín trauma', 'Ferno', 'Trauma Bag'], ['DEA', 'Philips', 'HeartStart FRx'], ['Tabla espinal', 'Ferno', 'Najo']],
  'Forestal': [['Batefuego', 'Nacional', 'BF-1'], ['Mochila forestal 20 L', 'Vallfirest', 'MF-20'], ['Motosierra', 'Stihl', 'MS 382'], ['Rozón', 'Truper', 'R-120']],
  'Detección y medición': [['Cámara térmica', 'FLIR', 'K55'], ['Detector multigás', 'MSA', 'ALTAIR 4XR']]
};
const CARGA = ['Linterna de casco', 'Foco LED portátil', 'Radio portátil', 'DEA', 'Cámara térmica', 'Detector multigás', 'Cilindro de aire 6,8 L', 'Generador eléctrico'];
const PREFIJO = { 'B-2': 'B2', 'HX-2': 'HX2', 'H-2': 'H2' };
const SIGLA = { 'Mangueras': 'MAN', 'Pitones y gemelos': 'PIT', 'Equipos de respiración (ERA)': 'ERA', 'Herramientas de forzamiento': 'FOR', 'Iluminación y energía': 'ILU', 'Rescate': 'RES', 'Comunicaciones': 'COM', 'Primeros auxilios': 'PAX', 'Forestal': 'FST', 'Detección y medición': 'DET' };
const MAQ_CATS = {
  'B-2': Object.keys(CAT_ITEMS).filter(c => c !== 'Rescate'),
  'HX-2': ['Mangueras', 'Pitones y gemelos', 'Equipos de respiración (ERA)', 'Herramientas de forzamiento', 'Iluminación y energía', 'Comunicaciones', 'Forestal'],
  'H-2': ['Rescate', 'Herramientas de forzamiento', 'Iluminación y energía', 'Primeros auxilios', 'Comunicaciones', 'Detección y medición', 'Equipos de respiración (ERA)']
};
const SUBCAT = { 'Mangueras': ['Ataque', 'Alimentación', 'Forestal'], 'Pitones y gemelos': ['Pitones', 'Divisores'], 'Equipos de respiración (ERA)': ['Equipo completo', 'Cilindros', 'Máscaras'], 'Herramientas de forzamiento': ['Palanca', 'Corte', 'Golpe'], 'Iluminación y energía': ['Portátil', 'Fija', 'Generación'], 'Rescate': ['Hidráulico', 'Levante', 'Altura'], 'Comunicaciones': ['Portátil', 'Móvil'], 'Primeros auxilios': ['Trauma', 'Reanimación', 'Inmovilización'], 'Forestal': ['Manual', 'Agua', 'Motorizado'], 'Detección y medición': ['Térmica', 'Gases'] };
const inventario = []; const categorias = []; const cortinas = [];
MAQUINAS.forEach(m => {
  CORTINAS.forEach(c => cortinas.push({ maquina: m, cortina: c }));
  const cnt = {};
  MAQ_CATS[m].forEach(cat => {
    categorias.push({ maquina: m, categoria: cat });
    CAT_ITEMS[cat].forEach((it, j) => {
      const cuantos = cat === 'Mangueras' ? randInt(2, 4) : (cat === 'Comunicaciones' || cat === 'Iluminación y energía' ? randInt(1, 3) : randInt(1, 2));
      for (let k = 0; k < cuantos; k++) {
        cnt[cat] = (cnt[cat] || 0) + 1;
        const uid = PREFIJO[m] + '-' + SIGLA[cat] + '-' + String(cnt[cat]).padStart(3, '0');
        const cortina = cat === 'Comunicaciones' ? 'Cabina' : cat === 'Equipos de respiración (ERA)' ? pick(['Cabina', 'G1', 'G2']) : cat === 'Mangueras' ? pick(['GR', 'Techo', 'G5', 'G6']) : pick(CORTINAS.slice(2));
        const req = CARGA.includes(it[0]);
        const noOp = R() < 0.07;
        const it2 = {
          uid_inventario: uid, nombre: it[0] + (cuantos > 1 ? ' #' + (k + 1) : ''), maquina: m, categoria: cat, subcategoria: pick(SUBCAT[cat]),
          marca: it[1], modelo: it[2], numero_serie: 'SN' + randInt(100000, 999999), ano_fabricacion: randInt(2012, 2024),
          fecha_adquirida: randInt(2014, 2025) + '-' + pad(randInt(1, 12)) + '-' + pad(randInt(1, 28)),
          cortina, posicion: pick(['Superior', 'Media', 'Inferior', 'Puerta', 'Piso']),
          estado_asignacion: R() < 0.9 ? 'Asignado' : pick(['En bodega', 'Prestado']),
          estado_operativo: noOp ? pick(['No operativo', 'En mantención']) : 'Operativo',
          condicion: pick(['Nuevo', 'Bueno', 'Bueno', 'Bueno', 'Regular', 'Malo']),
          ubicacion_actual: R() < 0.08 ? 'Taller de mantención Cuartel' : m + ' ' + cortina,
          requiere_carga: req, foto_url: null
        };
        if (req) {
          if (R() < 0.9) {
            it2.nivel_carga = pick([100, 100, 95, 90, 80, 75, 60, 45, 30, 15, 0]);
            it2.fecha_ultimo_nivel_carga = addDays(HOY, -randInt(0, 40));
          } else { it2.nivel_carga = null; }
          if (R() < 0.5) { it2.historial_calibracion = pick(['Calibrado OK', 'Prueba hidrostática OK', 'Bump test OK']); it2.fecha_ultima_calibracion = addDays(HOY, -randInt(10, 200)); }
          if (R() < 0.7) { it2.ultima_intervencion = addDays(HOY, -randInt(20, 300)); it2.proxima_intervencion = addDays(HOY, randInt(-20, 120)); }
        }
        inventario.push(it2);
      }
    });
  });
});

// ───────── Bitácoras ─────────
const bitacoras = [];
for (let i = 0; i < 60; i++) {
  const it = pick(inventario);
  bitacoras.push({
    uid_inventario: it.uid_inventario, nombre_material: it.nombre, maquina: it.maquina, fecha_registro: addDays(HOY, -randInt(0, 120)),
    ubicacion_actual: it.ubicacion_actual, nivel_carga: it.requiere_carga ? String(pick([100, 90, 70, 40])) : null,
    historial_calibracion: it.requiere_carga ? pick(['Calibrado OK', 'Pendiente', null]) : null,
    ultima_intervencion: R() < 0.4 ? addDays(HOY, -randInt(10, 200)) : null, proxima_intervencion: R() < 0.4 ? addDays(HOY, randInt(5, 150)) : null,
    historial_danos: R() < 0.2 ? pick(['Abolladura menor en carcasa', 'Acople con filtración', 'Correa cortada']) : null,
    ultimo_uso: addDays(HOY, -randInt(0, 30)), ultimo_lavado: R() < 0.5 ? addDays(HOY, -randInt(0, 60)) : null,
    observaciones_adicionales: R() < 0.35 ? pick(['Se repone después de 10-0-1.', 'Revisión mensual de material menor.', 'Se informa al Teniente de Máquinas.', 'Queda en carga en sala de radios.']) : null,
    usuario_registro: nombre(pick(['229', '244', '225', '226']))
  });
}
bitacoras.sort((a, b) => b.fecha_registro.localeCompare(a.fecha_registro));

// ───────── Auditorías ─────────
const auditoriaSistema = [];
for (let i = 0; i < 40; i++) {
  const it = pick(inventario); const acc = pick(['CREAR', 'ACTUALIZAR', 'ACTUALIZAR', 'ACTUALIZAR', 'ELIMINAR']);
  auditoriaSistema.push({
    id: i + 1, accion: acc, tabla_afectada: pick(['inventario_materiales', 'inventario_materiales', 'bitacora_materiales', 'usuarios']),
    registro_afectado: it.uid_inventario, usuario_responsable: nombre(pick(['229', '244', '225'])),
    created_at: addDays(HOY, -Math.floor(i * 2.5)) + 'T' + pad(randInt(8, 22)) + ':' + pad(randInt(0, 59)) + ':00-03:00',
    detalles: acc === 'ACTUALIZAR' ? { antes: { estado_operativo: 'Operativo', cortina: 'G3' }, despues: { estado_operativo: it.estado_operativo, cortina: it.cortina } } : { maquina: it.maquina, nombre: it.nombre }
  });
}
const auditoriaPd = [];
partes.slice(-40).reverse().forEach((p, i) => {
  auditoriaPd.push({ nombre: p.reportado_por_nombre, clave: p.reportado_por, accion: 'crear', referencia: p.codigo, fecha: p.creado_en, entidad: 'parte', antes: null, despues: { codigo: p.codigo } });
  if (i % 5 === 0) auditoriaPd.push({ nombre: nombre(ADMIN), clave: ADMIN, accion: 'actualizar_admin', referencia: p.codigo, fecha: p.fecha_inicio + 'T23:10:00-03:00', entidad: 'parte', antes: {}, despues: {} });
});
guardias.slice(-25).reverse().forEach(g => auditoriaPd.push({ nombre: g.creado_por, clave: g.integrantes[0].clave, accion: g.version > 1 ? 'actualizar' : 'crear', referencia: g.uid, fecha: g.fecha + 'T' + (g.tipo === 'Diurna' ? '09:05' : '21:40') + ':00-03:00', entidad: 'guardia', antes: null, despues: {} }));
auditoriaPd.push({ nombre: nombre(ADMIN), clave: ADMIN, accion: 'menus_admin', referencia: '226', fecha: '2026-10-21T18:20:00-03:00', entidad: 'usuario', antes: { menus: [] }, despues: { menus: ['estadisticas', 'emergencias'] } });
auditoriaPd.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

const adminMenus = { '226': ['emergencias', 'estadisticas'], '231': ['guardias'], '211': ['estadisticas'] };

module.exports = { addDays, HOY, ADMIN, PERSONAS, RENTADO, CARGOS, ASIGNACIONES, P, nombre, partes, unidades, asistencia, guardias, inventario, categorias, cortinas, MAQUINAS, bitacoras, auditoriaSistema, auditoriaPd, adminMenus };
