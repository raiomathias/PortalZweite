/** Modelo del parte de emergencia: estado del formulario, validación, payload (idéntico al de la app anterior), borrador y resultado. */
import type { EmergenciaPayload, Persona } from '@/api/types';
import { esHora } from '@/lib/fechas';
import type { Categoria } from '@/lib/formato';

/** Orden en que la app anterior enviaba el material mayor. */
export const MAQUINAS = ['B-2', 'HX-2', 'H-2'] as const;
export type Maquina = (typeof MAQUINAS)[number];
/** La bomba interna solo se pregunta para estas máquinas, como en la app anterior. */
export const CON_BOMBA: readonly Maquina[] = ['B-2', 'HX-2'];
export const DESCRIPCION_MAQUINA: Record<Maquina, string> = { 'B-2': 'Bomba', 'HX-2': 'Forestal / multipropósito', 'H-2': 'Rescate' };
/** Orden de la asistencia en el payload (igual que antes) y en pantalla. */
export const CATS_PAYLOAD: Categoria[] = ['honorarios', 'activos', 'confederados', 'aspirantes'];
export const CATS_UI: Categoria[] = ['activos', 'honorarios', 'confederados', 'aspirantes'];

export interface MaterialMenor { nombre: string; cantidad: number }
export interface UnidadForm { activa: boolean; conductor: Persona | null; kmSalida: string; kmRegreso: string; bomba: boolean; material: MaterialMenor[] }
export interface FormEmergencia {
  fecha: string; horaInicio: string; horaTermino: string; mandoCBPM: string; mandoCompania: Persona | null;
  tipoActo: string; direccion: string; ciudad: string; propietario: string; encargado: string; contacto: string; obsAntecedentes: string;
  unidades: Record<Maquina, UnidadForm>; maquinas: string[]; maquinaPendiente: string; obsMatMayor: string;
  asistentes: Record<Categoria, Persona[]>;
  /** Claves de asistentes que cubrieron cuartel (no fueron al lugar). El resto fue al llamado. */
  cuartel: string[];
}
const unidadVacia = (): UnidadForm => ({ activa: false, conductor: null, kmSalida: '', kmRegreso: '', bomba: false, material: [] });
export const formVacio = (): FormEmergencia => ({
  fecha: '', horaInicio: '', horaTermino: '', mandoCBPM: '', mandoCompania: null,
  tipoActo: '', direccion: '', ciudad: 'Puerto Montt', propietario: '', encargado: '', contacto: '', obsAntecedentes: '',
  unidades: { 'B-2': unidadVacia(), 'HX-2': unidadVacia(), 'H-2': unidadVacia() }, maquinas: [], maquinaPendiente: '', obsMatMayor: '',
  asistentes: { activos: [], honorarios: [], confederados: [], aspirantes: [] }, cuartel: [],
});
export const tieneContenido = (f: FormEmergencia) => JSON.stringify(f) !== JSON.stringify(formVacio());

// ── Secciones y validación ──
export const SECCIONES = [
  { id: 'cuando', titulo: 'Cuándo y mando', corto: 'Cuándo' },
  { id: 'lugar', titulo: 'Lugar y acto', corto: 'Lugar' },
  { id: 'material', titulo: 'Material mayor', corto: 'Material' },
  { id: 'asistencia', titulo: 'Asistencia', corto: 'Asistencia' },
  { id: 'revisar', titulo: 'Revisar y enviar', corto: 'Revisar' },
] as const;
export type Seccion = (typeof SECCIONES)[number]['id'];
export const esSeccion = (s: unknown): s is Seccion => SECCIONES.some((x) => x.id === s);

/** Campos obligatorios: los mismos que exigía `guardarEmergencia()`. */
export type Campo = 'fecha' | 'horaInicio' | 'horaTermino' | 'mandoCBPM' | 'mandoCompania' | 'tipoActo' | 'direccion' | 'ciudad';
export const CAMPOS: Record<Campo, { seccion: Seccion; etiqueta: string }> = {
  fecha: { seccion: 'cuando', etiqueta: 'Fecha de inicio' },
  horaInicio: { seccion: 'cuando', etiqueta: 'Hora de inicio' },
  horaTermino: { seccion: 'cuando', etiqueta: 'Hora de término' },
  mandoCBPM: { seccion: 'cuando', etiqueta: 'Mando CBPM' },
  mandoCompania: { seccion: 'cuando', etiqueta: 'Mando de Compañía' },
  tipoActo: { seccion: 'lugar', etiqueta: 'Tipo de acto' },
  direccion: { seccion: 'lugar', etiqueta: 'Dirección' },
  ciudad: { seccion: 'lugar', etiqueta: 'Ciudad' },
};
export type Errores = Partial<Record<Campo, string>>;
const HORA_MAL = 'Escribe la hora en 24 horas, por ejemplo 15:42.';
export function validar(f: FormEmergencia): Errores {
  const e: Errores = {};
  if (!f.fecha) e.fecha = 'Indica la fecha de inicio (día-mes-año).';
  if (!f.horaInicio.trim()) e.horaInicio = 'Indica la hora de inicio.'; else if (!esHora(f.horaInicio)) e.horaInicio = HORA_MAL;
  if (!f.horaTermino.trim()) e.horaTermino = 'Indica la hora de término.'; else if (!esHora(f.horaTermino)) e.horaTermino = HORA_MAL;
  if (!f.mandoCBPM.trim()) e.mandoCBPM = 'Indica el mando del Cuerpo (clave radial).';
  if (!f.mandoCompania) e.mandoCompania = 'Elige al Mando de Compañía.';
  if (!f.tipoActo.trim()) e.tipoActo = 'Indica el tipo de acto.';
  if (!f.direccion.trim()) e.direccion = 'Indica la dirección.';
  if (!f.ciudad.trim()) e.ciudad = 'Indica la ciudad.';
  return e;
}
export const totalAsistentes = (f: FormEmergencia) => CATS_PAYLOAD.reduce((n, c) => n + f.asistentes[c].length, 0);
/** Cuántos de los asistentes marcados cubrieron cuartel. */
export const totalCuartel = (f: FormEmergencia) => CATS_PAYLOAD.reduce((n, c) => n + f.asistentes[c].filter((p) => f.cuartel.includes(p.clave)).length, 0);
export const maquinasConcurrentes = (f: FormEmergencia) => { const t = f.maquinaPendiente.trim(); return t ? [...f.maquinas, t] : f.maquinas; };
export const textoMaterial = (m: MaterialMenor[]) => m.map((t) => `${t.nombre} x${t.cantidad}`).join(', ');

/** Payload de `pd_guardar_emergencia`, con la misma forma y orden que el de la app anterior. `horaCierre` es la hora actual de Chile. */
export function construirPayload(f: FormEmergencia, horaCierre: string): EmergenciaPayload {
  const materialMayor = MAQUINAS.filter((u) => f.unidades[u].activa);
  const bombaInterna = CON_BOMBA.filter((u) => f.unidades[u].activa && f.unidades[u].bomba);
  return {
    fechaInicio: f.fecha, horaInicio: f.horaInicio, horaTermino: f.horaTermino,
    horaCierre, mandoCBPM: f.mandoCBPM, mandoCompania: f.mandoCompania!.clave,
    maquinas: maquinasConcurrentes(f).join(', '), tipoActo: f.tipoActo, direccion: f.direccion, ciudad: f.ciudad,
    propietarioRut: f.propietario, encargadoRut: f.encargado, contacto: f.contacto,
    observacionesAntecedentes: f.obsAntecedentes, materialMayor, bombaInterna,
    observacionesMaterialMayor: f.obsMatMayor,
    unidades: materialMayor.map((u) => ({
      unidad: u, conductor: f.unidades[u].conductor?.clave || null, kmSalida: f.unidades[u].kmSalida, kmRegreso: f.unidades[u].kmRegreso,
      bombaInterna: bombaInterna.includes(u), materialMenor: textoMaterial(f.unidades[u].material),
    })),
    asistentes: CATS_PAYLOAD.flatMap((c) => f.asistentes[c].map((p) => ({ clave: p.clave, nombre: p.nombre, categoria: c, cuartel: f.cuartel.includes(p.clave) }))),
  };
}

// ── Borrador local ──
/** Uno por usuario: en un equipo compartido nadie ve ni pisa el de otra persona. */
const claveBorrador = (usuario: string) => `pz-borrador-emergencia:${usuario}`;
/** Clave única de versiones anteriores; se sigue leyendo para no perder un parte a medio llenar. */
const CLAVE_ANTERIOR = 'pz-borrador-emergencia';
export interface Borrador { v: 1; usuario: string; guardado: string; seccion: Seccion; form: FormEmergencia; sinConfirmar?: boolean }
export function leerBorrador(usuario: string): Borrador | null {
  try {
    const b = JSON.parse(localStorage.getItem(claveBorrador(usuario)) || localStorage.getItem(CLAVE_ANTERIOR) || 'null') as Borrador | null;
    if (!b || b.v !== 1 || b.usuario !== usuario || !b.form || typeof b.form !== 'object') return null;
    const base = formVacio();
    const form: FormEmergencia = { ...base, ...b.form, unidades: { ...base.unidades }, asistentes: { ...base.asistentes } };
    for (const u of MAQUINAS) form.unidades[u] = { ...base.unidades[u], ...(b.form.unidades?.[u] ?? {}) };
    for (const c of CATS_PAYLOAD) form.asistentes[c] = Array.isArray(b.form.asistentes?.[c]) ? b.form.asistentes[c] : [];
    if (!Array.isArray(form.maquinas)) form.maquinas = [];
    form.cuartel = Array.isArray(b.form.cuartel) ? b.form.cuartel.filter((c) => typeof c === 'string') : [];
    if (!tieneContenido(form)) return null;
    return { ...b, form, seccion: esSeccion(b.seccion) ? b.seccion : 'cuando' };
  } catch { return null; }
}
/** Quita el borrador de la clave anterior, solo si es de esa persona. */
function quitarAnterior(usuario: string) { const a = localStorage.getItem(CLAVE_ANTERIOR); if (a && (JSON.parse(a) as Borrador | null)?.usuario === usuario) localStorage.removeItem(CLAVE_ANTERIOR); }
export function guardarBorrador(b: Borrador) { try { localStorage.setItem(claveBorrador(b.usuario), JSON.stringify(b)); quitarAnterior(b.usuario); } catch { /* sin almacenamiento */ } }
export function borrarBorrador(usuario: string) { try { localStorage.removeItem(claveBorrador(usuario)); quitarAnterior(usuario); } catch { /* sin almacenamiento */ } }

// ── Resultado (pantalla «Parte registrado») ──
export const CLAVE_RESULTADO = 'pz-parte-listo';
export interface ResultadoParte {
  id: number; codigo: string;
  resumen: { tipoActo: string; direccion: string; fecha: string; horaInicio: string; horaTermino: string; asistentes: number };
}
export function guardarResultado(r: ResultadoParte | null) {
  try { if (r) sessionStorage.setItem(CLAVE_RESULTADO, JSON.stringify(r)); else sessionStorage.removeItem(CLAVE_RESULTADO); } catch { /* sin almacenamiento */ }
}
export function leerResultado(): ResultadoParte | null {
  try { const r = JSON.parse(sessionStorage.getItem(CLAVE_RESULTADO) || 'null'); return r && typeof r.id === 'number' && typeof r.codigo === 'string' ? r : null; } catch { return null; }
}