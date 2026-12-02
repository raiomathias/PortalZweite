'use strict';
/** Backend simulado de material mayor, conductores habilitados y cargos (con estado en memoria mientras corre el servidor). */
const D = require('./data');
const { nombre, HOY, PERSONAS, ADMIN } = D;

const ts = (fecha, hora) => `${fecha}T${hora}:00-03:00`;
const carros = [
  { nombre: 'B-2', activa: true, tipo: 'Carro bomba', descripcion: 'Bomba', marca: 'Renault', modelo: 'Camiva Midlum 260', anio: 2008, patente: 'BJKL-42', estado: 'en_servicio', estado_motivo: null, estado_desde: ts('2026-10-02', '18:20'), estado_por: nombre(ADMIN), foto_url: null, observaciones: null, orden: 10, baja_motivo: null, baja_fecha: null },
  { nombre: 'HX-2', activa: true, tipo: 'Carro bomba', descripcion: 'Forestal / multipropósito', marca: 'Iveco Magirus', modelo: 'EuroCargo FF 160E30', anio: 2016, patente: 'HFRT-18', estado: 'en_reparacion', estado_motivo: 'En taller por cambio de embrague. Vuelve aprox. el 5 de diciembre.', estado_desde: ts('2026-11-24', '09:10'), estado_por: nombre('226'), foto_url: null, observaciones: 'Lleva kit forestal completo.', orden: 20, baja_motivo: null, baja_fecha: null },
  { nombre: 'H-2', activa: true, tipo: 'Carro de rescate', descripcion: 'Rescate', marca: 'MAN Magirus', modelo: 'TGM 18320', anio: 2022, patente: 'RXPT-77', estado: 'en_servicio', estado_motivo: null, estado_desde: ts('2026-01-15', '12:00'), estado_por: nombre(ADMIN), foto_url: null, observaciones: null, orden: 30, baja_motivo: null, baja_fecha: null },
  { nombre: 'B-1A', activa: false, tipo: 'Carro bomba', descripcion: 'Bomba antigua', marca: 'Mercedes-Benz', modelo: 'Atego 1725', anio: 1996, patente: null, estado: 'fuera_servicio', estado_motivo: 'Dado de baja', estado_desde: ts('2024-06-30', '10:00'), estado_por: nombre(ADMIN), foto_url: null, observaciones: null, orden: 90, baja_motivo: 'Donado al Cuerpo de Bomberos de Calbuco.', baja_fecha: '2024-06-30' },
];
const historial = {
  'HX-2': [{ id: 3, fecha: ts('2026-11-24', '09:10'), estado_anterior: 'en_servicio', estado: 'en_reparacion', motivo: 'En taller por cambio de embrague. Vuelve aprox. el 5 de diciembre.', clave: '226', nombre: nombre('226') },
    { id: 2, fecha: ts('2026-08-02', '17:30'), estado_anterior: 'fuera_servicio', estado: 'en_servicio', motivo: 'Bomba reparada', clave: ADMIN, nombre: nombre(ADMIN) },
    { id: 1, fecha: ts('2026-07-28', '22:05'), estado_anterior: 'en_servicio', estado: 'fuera_servicio', motivo: 'Falla de la bomba en el 10-1 de Mirasol', clave: '226', nombre: nombre('226') }],
  'B-2': [], 'H-2': [], 'B-1A': [{ id: 4, fecha: ts('2024-06-30', '10:00'), estado_anterior: 'fuera_servicio', estado: 'baja', motivo: 'Donado al Cuerpo de Bomberos de Calbuco.', clave: ADMIN, nombre: nombre(ADMIN) }],
};
let idHist = 10;

// Habilitaciones: los conductores de los datos de ejemplo; no todos en todos los carros.
const habil = {}; // usuario -> { maquina: desde }
PERSONAS.filter((p) => p[4]).forEach((p, i) => {
  habil[p[0]] = { 'B-2': '2023-03-01' };
  if (i % 2 === 0) habil[p[0]]['HX-2'] = '2024-05-10';
  if (i % 3 !== 1) habil[p[0]]['H-2'] = '2025-01-20';
});

const MENUS = ['estadisticas', 'emergencias', 'guardias', 'auditoria'];
const PERMISOS = ['puede_ver', 'puede_editar_basico', 'puede_editar_bitacora', 'puede_agregar_eliminar_material', 'puede_cambiar_uid_maquina', 'puede_gestionar_material_mayor', 'puede_gestionar_conductores', 'acceso_panel_usuarios', 'puede_ver_contrasenas'];
const perm = (lista) => Object.fromEntries(PERMISOS.map((k) => [k, k === 'puede_ver' || lista.includes(k)]));
let cargos = [
  { rol: 'Aspirante', descripcion: 'En formación: solo consulta.', orden: 10, admin_menus: [], permisos: perm([]) },
  { rol: 'Voluntario', descripcion: null, orden: 20, admin_menus: [], permisos: perm(['puede_editar_basico', 'puede_editar_bitacora']) },
  { rol: 'Encargado de material menor', descripcion: null, orden: 30, admin_menus: [], permisos: perm(['puede_editar_basico', 'puede_editar_bitacora', 'puede_agregar_eliminar_material', 'puede_cambiar_uid_maquina']) },
  { rol: 'Oficial', descripcion: 'Oficiales de la Compañía.', orden: 40, admin_menus: ['estadisticas'], permisos: perm(['puede_editar_basico', 'puede_editar_bitacora', 'puede_agregar_eliminar_material', 'puede_cambiar_uid_maquina', 'puede_gestionar_material_mayor', 'puede_gestionar_conductores']) },
  { rol: 'Administrador de sistema', descripcion: null, orden: 99, admin_menus: [], permisos: perm(PERMISOS) },
];

const err = (message) => ({ __error: { message, code: 'P0001' } });
const anio = HOY.slice(0, 4), mes = HOY.slice(0, 7);
const salidasDe = (m) => D.unidades.filter((u) => u.unidad === m).map((u) => ({ u, p: D.partes.find((p) => p.id === u.parte_id) })).filter((x) => x.p && !x.p.es_prueba)
  .sort((a, b) => (b.p.fecha_inicio + b.p.hora_inicio).localeCompare(a.p.fecha_inicio + a.p.hora_inicio) || b.p.id - a.p.id);
const km = (s) => { const d = String(s || '').replace(/\D/g, ''); return d && d.length < 10 ? Number(d) : null; };

function carroJson(c) {
  const inv = D.inventario.filter((i) => i.maquina === c.nombre);
  const venc = (i) => i.requiere_carga && i.proxima_intervencion && i.proxima_intervencion < HOY;
  const s = salidasDe(c.nombre);
  const conKm = s.find((x) => km(x.u.km_regreso) ?? km(x.u.km_salida));
  return {
    ...c,
    material: { total: inv.length, no_operativos: inv.filter((i) => i.estado_operativo !== 'Operativo').length, con_carga: inv.filter((i) => i.requiere_carga).length, cargas_vencidas: inv.filter(venc).length, cargas_por_vencer: inv.filter((i) => i.requiere_carga && i.proxima_intervencion >= HOY && i.proxima_intervencion <= '2026-12-12').length },
    conductores: Object.keys(habil).filter((u) => habil[u][c.nombre]).sort(),
    salidas: { anio: s.filter((x) => x.p.fecha_inicio.startsWith(anio)).length, mes: s.filter((x) => x.p.fecha_inicio.startsWith(mes)).length },
    ultima_salida: s[0] ? { parte_id: s[0].p.id, codigo: s[0].p.codigo, fecha: s[0].p.fecha_inicio, tipo_acto: s[0].p.tipo_acto, conductor: s[0].u.conductor } : null,
    km: conKm ? km(conKm.u.km_regreso) ?? km(conKm.u.km_salida) : null,
  };
}
function detalle(nom) {
  const c = carros.find((x) => x.nombre === nom); if (!c) return err('No existe la máquina ' + nom);
  const inv = D.inventario.filter((i) => i.maquina === nom);
  const comp = {};
  inv.forEach((i) => { const k = i.cortina || 'Sin compartimento'; comp[k] = comp[k] || { cortina: k, total: 0, no_operativos: 0 }; comp[k].total++; if (i.estado_operativo !== 'Operativo') comp[k].no_operativos++; });
  const s = salidasDe(nom);
  return {
    ...carroJson(c),
    compartimentos: Object.values(comp).sort((a, b) => a.cortina.localeCompare(b.cortina)),
    habilitados: Object.keys(habil).filter((u) => habil[u][nom]).map((u) => {
      const mias = s.filter((x) => x.u.conductor === u);
      return { usuario: u, nombre: nombre(u), foto_url: null, desde: habil[u][nom], conducciones_anio: mias.filter((x) => x.p.fecha_inicio.startsWith(anio)).length, ultima_conduccion: mias[0] ? mias[0].p.fecha_inicio : null };
    }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    historial: historial[nom] || [],
    ultimas_salidas: s.slice(0, 15).map((x) => ({ parte_id: x.p.id, codigo: x.p.codigo, fecha: x.p.fecha_inicio, tipo_acto: x.p.tipo_acto, direccion: x.p.direccion, conductor: x.u.conductor, km_salida: x.u.km_salida, km_regreso: x.u.km_regreso })),
  };
}
function conductores() {
  return Object.keys(habil).filter((u) => Object.keys(habil[u]).length).map((u) => {
    const mias = D.unidades.filter((x) => x.conductor === u).map((x) => D.partes.find((p) => p.id === x.parte_id)).filter((p) => p && !p.es_prueba).sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio));
    return { usuario: u, nombre: nombre(u), foto_url: null, categoria: (D.P[u] || {}).cat, habilitaciones: carros.filter((c) => habil[u][c.nombre]).map((c) => ({ maquina: c.nombre, desde: habil[u][c.nombre] })),
      conducciones_anio: mias.filter((p) => p.fecha_inicio.startsWith(anio)).length, ultima_conduccion: mias[0] ? mias[0].fecha_inicio : null };
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
const cuantos = (rol) => PERSONAS.filter((p) => p[3] === rol).length;
const cargosJson = () => cargos.slice().sort((a, b) => a.orden - b.orden).map((c) => ({ ...c, sistema: c.rol === 'Administrador de sistema', personas: cuantos(c.rol) }));

function handle(name, a) {
  switch (name) {
    case 'pd_carros': return carros.slice().sort((x, y) => Number(!x.activa) - Number(!y.activa) || x.orden - y.orden).map(carroJson);
    case 'pd_carro_detalle': return detalle(a.p_maquina);
    case 'pd_guardar_carro': {
      const d = a.p_datos || {}; const nom = String(d.nombre || '').trim().toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9-]{0,9}$/.test(nom)) return err('El nombre del carro debe ser corto, en mayúsculas, como B-2 o RX-2.');
      let c = carros.find((x) => x.nombre === nom);
      if (a.p_nuevo) {
        if (c) return err('Ya existe un carro llamado ' + nom + '.');
        c = { nombre: nom, activa: true, estado: 'en_servicio', estado_motivo: null, estado_desde: new Date().toISOString(), estado_por: nombre(ADMIN), foto_url: null, orden: 100, baja_motivo: null, baja_fecha: null };
        carros.push(c); historial[nom] = [];
      } else if (!c) return err('No existe la máquina ' + nom);
      Object.assign(c, { tipo: d.tipo || null, descripcion: d.descripcion || null, marca: d.marca || null, modelo: d.modelo || null, anio: d.anio ? Number(d.anio) : null, patente: d.patente ? String(d.patente).toUpperCase() : null, observaciones: d.observaciones || null, orden: d.orden ? Number(d.orden) : c.orden });
      return carroJson(c);
    }
    case 'pd_carro_foto': { const c = carros.find((x) => x.nombre === a.p_maquina); if (c) c.foto_url = a.p_url; return { ok: true }; }
    case 'pd_carro_estado': {
      const c = carros.find((x) => x.nombre === a.p_maquina); if (!c) return err('No existe la máquina');
      if (a.p_estado !== 'en_servicio' && !String(a.p_motivo || '').trim()) return err('Indica el motivo.');
      (historial[c.nombre] = historial[c.nombre] || []).unshift({ id: ++idHist, fecha: new Date().toISOString(), estado_anterior: c.estado, estado: a.p_estado, motivo: a.p_motivo || null, clave: ADMIN, nombre: nombre(ADMIN) });
      Object.assign(c, { estado: a.p_estado, estado_motivo: a.p_motivo || null, estado_desde: new Date().toISOString(), estado_por: nombre(ADMIN) });
      return carroJson(c);
    }
    case 'pd_carro_baja': {
      const c = carros.find((x) => x.nombre === a.p_maquina); if (!c) return err('No existe la máquina');
      if (a.p_baja) {
        const n = D.inventario.filter((i) => i.maquina === c.nombre).length;
        if (n) return err(`El carro aún tiene ${n} ítem(s) de material menor. Muévelos a otro carro o elimínalos antes de darlo de baja.`);
        Object.assign(c, { activa: false, baja_motivo: a.p_motivo, baja_fecha: HOY, estado: 'fuera_servicio', estado_motivo: 'Dado de baja' });
        Object.keys(habil).forEach((u) => delete habil[u][c.nombre]);
      } else Object.assign(c, { activa: true, baja_motivo: null, baja_fecha: null, estado: 'fuera_servicio', estado_motivo: 'Reactivado: revisar antes de ponerlo en servicio' });
      return carroJson(c);
    }
    case 'pd_conductores': return conductores();
    case 'pd_habilitar_conductor': {
      habil[a.p_usuario] = habil[a.p_usuario] || {};
      if (a.p_habilitado) habil[a.p_usuario][a.p_maquina] = a.p_desde || HOY; else delete habil[a.p_usuario][a.p_maquina];
      return { ok: true };
    }
    case 'pd_set_habilitaciones': {
      const prev = habil[a.p_usuario] || {}; const n = {};
      (a.p_maquinas || []).forEach((m) => { n[m] = prev[m] || HOY; });
      habil[a.p_usuario] = n; return { ok: true, cambios: true };
    }
    case 'pd_cargos': return cargosJson();
    case 'pd_admin_guardar_cargo': {
      const d = a.p_datos || {}; const rol = String(d.rol || '').trim();
      if (!rol) return err('Escribe el nombre del cargo (máximo 60 caracteres).');
      if ((d.admin_menus || []).some((m) => !MENUS.includes(m))) return err('Menú del panel no permitido.');
      let c = a.p_rol ? cargos.find((x) => x.rol === a.p_rol) : null;
      if (a.p_rol && !c) return err('No existe el cargo «' + a.p_rol + '».');
      if (cargos.some((x) => x.rol.toLowerCase() === rol.toLowerCase() && x !== c)) return err('Ya existe un cargo llamado «' + rol + '».');
      if (c && c.rol === 'Administrador de sistema') { if (rol !== c.rol) return err('El cargo Administrador de sistema no se puede renombrar.'); c.descripcion = d.descripcion || null; return { ok: true, rol }; }
      if (!c) { c = { rol, descripcion: null, orden: 100, admin_menus: [], permisos: perm([]) }; cargos.push(c); }
      if (c.rol !== rol) { PERSONAS.forEach((p) => { if (p[3] === c.rol) p[3] = rol; }); c.rol = rol; }
      Object.assign(c, { descripcion: d.descripcion || null, orden: d.orden ?? c.orden, admin_menus: [...new Set(d.admin_menus || [])], permisos: { ...c.permisos, ...Object.fromEntries(Object.entries(d.permisos || {}).filter(([k]) => PERMISOS.includes(k))) } });
      return { ok: true, rol };
    }
    case 'pd_admin_eliminar_cargo': {
      if (a.p_rol === 'Administrador de sistema') return err('El cargo Administrador de sistema no se puede eliminar.');
      const n = cuantos(a.p_rol);
      if (n && !a.p_reasignar) return err(`El cargo tiene ${n} persona(s): elige a qué cargo pasan.`);
      PERSONAS.forEach((p) => { if (p[3] === a.p_rol) p[3] = a.p_reasignar; });
      cargos = cargos.filter((c) => c.rol !== a.p_rol); return { ok: true, reasignados: n };
    }
    default: return undefined;
  }
}
/** Para `obtener_datos_iniciales` y `pd_directorio`. */
const carrosBreve = () => carros.filter((c) => c.activa).sort((a, b) => a.orden - b.orden).map((c) => ({ nombre: c.nombre, estado: c.estado, estado_motivo: c.estado_motivo, descripcion: c.descripcion }));
const habilitaciones = () => Object.fromEntries(Object.entries(habil).map(([u, m]) => [u, Object.keys(m).sort()]).filter(([, m]) => m.length));
const maquinasActivas = () => carrosBreve().map((c) => c.nombre);
module.exports = { handle, carrosBreve, habilitaciones, maquinasActivas };
