import type { AsistenteParte, FichaParte, PayloadPdf, UnidadParte } from '@/api/types';
import { esHora } from '@/lib/fechas';
import type { Categoria } from '@/lib/formato';

/** Unidades válidas del parte (las mismas que acepta el editor anterior). */
export const MAQUINAS = ['B-2', 'HX-2', 'H-2'] as const;
export type Maquina = (typeof MAQUINAS)[number];
export const ORDEN_CATEGORIAS: Categoria[] = ['activos', 'honorarios', 'confederados', 'aspirantes'];

export interface UnidadForm {
  activa: boolean;
  /** El parte ya traía una fila de unidad para esta máquina. */
  teniaFila: boolean;
  conductor: string; kmSalida: string; kmRegreso: string; bomba: boolean; materialMenor: string;
}
/**
 * `cuartel`: cubrió cuartel en vez de ir al lugar de la emergencia.
 * `preseleccion`: lista por una preselección (actividad). La agrega el servidor: no se envía al guardar.
 */
export interface AsistenteForm { clave: string | null; nombre: string; categoria: Categoria; cuartel: boolean; preseleccion?: boolean }
export interface ParteForm {
  codigo: string; anio: string; numero: string; es_prueba: boolean; reportado_por: string; reportado_por_nombre: string;
  fecha_inicio: string; hora_inicio: string; hora_termino: string; hora_cierre: string; mando_cbpm: string; mando_compania: string;
  tipo_acto: string; direccion: string; ciudad: string; propietario_rut: string; encargado_rut: string; contacto: string;
  observaciones_antecedentes: string; observaciones_material_mayor: string;
  concurrentes: string[];
  unidades: Record<Maquina, UnidadForm>;
  /** Valores de material mayor / bomba interna que no son B-2, HX-2 ni H-2 (se conservan tal cual). */
  otrosMayor: string[]; otrasBombas: string[];
  asistencia: AsistenteForm[];
  /** Preseleccionados que se quitan de este parte al guardar (no vuelven a agregarse). */
  excluidos: string[];
}
export type ErroresParte = Partial<Record<keyof ParteForm, string>>;

const t = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const limpio = (v: unknown) => t(v).replace(/[|\r\n]/g, ' ').trim();
const esMaquina = (m: string): m is Maquina => (MAQUINAS as readonly string[]).includes(m);
const esCategoria = (c: string): c is Categoria => (ORDEN_CATEGORIAS as string[]).includes(c);
const lista = (txt: string) => txt.split(',').map((s) => s.trim()).filter(Boolean);

export function aFormulario(f: FichaParte): ParteForm {
  const p = f.parte;
  const mayor = Array.isArray(p.material_mayor) ? p.material_mayor.map(t) : [];
  const bombas = Array.isArray(p.bomba_interna) ? p.bomba_interna.map(t) : [];
  const unidades = {} as Record<Maquina, UnidadForm>;
  for (const m of MAQUINAS) {
    const u = (f.unidades || []).find((x) => t(x.unidad).toUpperCase() === m);
    unidades[m] = {
      activa: !!u || mayor.includes(m), teniaFila: !!u,
      conductor: limpio(u?.conductor), kmSalida: limpio(u?.km_salida), kmRegreso: limpio(u?.km_regreso),
      bomba: !!u?.bomba_interna || bombas.includes(m), materialMenor: limpio(u?.material_menor),
    };
  }
  return {
    codigo: t(p.codigo), anio: t(p.anio), numero: t(p.numero), es_prueba: !!p.es_prueba, reportado_por: t(p.reportado_por), reportado_por_nombre: t(p.reportado_por_nombre),
    fecha_inicio: t(p.fecha_inicio).slice(0, 10), hora_inicio: t(p.hora_inicio).slice(0, 5), hora_termino: t(p.hora_termino).slice(0, 5), hora_cierre: t(p.hora_cierre).slice(0, 5),
    mando_cbpm: t(p.mando_cbpm), mando_compania: t(p.mando_compania), tipo_acto: t(p.tipo_acto), direccion: t(p.direccion), ciudad: t(p.ciudad),
    propietario_rut: t(p.propietario_rut), encargado_rut: t(p.encargado_rut), contacto: t(p.contacto),
    observaciones_antecedentes: t(p.observaciones_antecedentes), observaciones_material_mayor: t(p.observaciones_material_mayor),
    concurrentes: lista(t(p.maquinas_concurrentes)),
    unidades, otrosMayor: mayor.filter((m) => !esMaquina(m)), otrasBombas: bombas.filter((m) => !esMaquina(m)),
    asistencia: (f.asistencia || []).map((a: AsistenteParte) => {
      const c = t(a.categoria).toLowerCase();
      return { clave: limpio(a.clave) || null, nombre: limpio(a.nombre), categoria: esCategoria(c) ? c : 'activos', cuartel: !!a.cuartel, preseleccion: a.preseleccion_id != null };
    }).filter((a) => a.nombre),
    excluidos: [],
  };
}

const REQUERIDOS: Array<[keyof ParteForm, string]> = [
  ['codigo', 'Falta el código del parte.'], ['reportado_por', 'Falta la clave de quien reportó.'], ['reportado_por_nombre', 'Falta el nombre de quien reportó.'],
  ['fecha_inicio', 'Falta la fecha (dd-mm-aaaa).'], ['hora_inicio', 'Falta la hora de inicio.'], ['hora_termino', 'Falta la hora de término.'], ['hora_cierre', 'Falta la hora de cierre.'],
  ['mando_cbpm', 'Falta el mando CBPM.'], ['mando_compania', 'Elige el mando de Compañía.'], ['tipo_acto', 'Falta el tipo de acto.'], ['direccion', 'Falta la dirección.'], ['ciudad', 'Falta la ciudad.'],
];
/** Mismas reglas que el editor anterior: campos obligatorios, año válido y correlativo mayor que cero. Además, horas en 24 h. */
export function validar(f: ParteForm): ErroresParte {
  const e: ErroresParte = {};
  for (const [k, msg] of REQUERIDOS) if (!String(f[k]).trim()) e[k] = msg;
  for (const k of ['hora_inicio', 'hora_termino', 'hora_cierre'] as const) if (!e[k] && !esHora(f[k])) e[k] = 'Escribe la hora en 24 h (HH:MM).';
  const anio = Number(f.anio.trim() || NaN), numero = Number(f.numero.trim() || NaN);
  if (!Number.isInteger(anio) || anio < 2000) e.anio = 'El año debe ser válido.';
  if (!Number.isInteger(numero) || numero < 1) e.numero = 'El número correlativo debe ser mayor que cero.';
  return e;
}

/** Arma `{ parte, unidades, asistencia }` con la misma forma que enviaba el editor anterior a `pd_admin_guardar_parte`. */
export function aPayload(f: ParteForm): { parte: Record<string, unknown>; unidades: UnidadParte[]; asistencia: Array<{ clave: string | null; nombre: string; categoria: string; cuartel: boolean }> } {
  const s = (k: keyof ParteForm) => String(f[k]).trim();
  const activas = MAQUINAS.filter((m) => f.unidades[m].activa);
  const parte = {
    codigo: s('codigo'), anio: Number(s('anio')), numero: Number(s('numero')), es_prueba: f.es_prueba,
    reportado_por: s('reportado_por'), reportado_por_nombre: s('reportado_por_nombre'),
    fecha_inicio: s('fecha_inicio'), hora_inicio: s('hora_inicio'), hora_termino: s('hora_termino'), hora_cierre: s('hora_cierre'),
    mando_cbpm: s('mando_cbpm'), mando_compania: s('mando_compania'),
    maquinas_concurrentes: f.concurrentes.join(', ') || null,
    tipo_acto: s('tipo_acto'), direccion: s('direccion'), ciudad: s('ciudad'),
    propietario_rut: s('propietario_rut') || null, encargado_rut: s('encargado_rut') || null, contacto: s('contacto') || null,
    observaciones_antecedentes: s('observaciones_antecedentes') || null,
    material_mayor: [...activas, ...f.otrosMayor],
    bomba_interna: [...activas.filter((m) => f.unidades[m].bomba), ...f.otrasBombas],
    observaciones_material_mayor: s('observaciones_material_mayor') || null,
  };
  const unidades: UnidadParte[] = [];
  for (const m of activas) {
    const u = f.unidades[m];
    const conductor = limpio(u.conductor), kmS = limpio(u.kmSalida), kmR = limpio(u.kmRegreso), mat = limpio(u.materialMenor);
    // Una máquina marcada sin ningún dato y sin fila previa no crea una fila vacía.
    if (!u.teniaFila && !conductor && !kmS && !kmR && !mat && !u.bomba) continue;
    unidades.push({ unidad: m, conductor: conductor || null, km_salida: kmS || null, km_regreso: kmR || null, bomba_interna: u.bomba, material_menor: mat || null });
  }
  // Las filas de preselección no se envían: el servidor las vuelve a calcular al guardar.
  const asistencia = f.asistencia.filter((a) => !a.preseleccion).map((a) => ({ clave: limpio(a.clave) || null, nombre: limpio(a.nombre), categoria: a.categoria, cuartel: a.cuartel }));
  return { parte, unidades, asistencia };
}

/** Nombre de archivo del PDF, igual que antes: Parte_2026-057_05-10-2026_Direccion.pdf */
export function nombreArchivoPdf(P: PayloadPdf): string {
  const f = /^(\d{4})-(\d{2})-(\d{2})/.exec(t(P.fechaInicio));
  const fecha = f ? `${f[3]}-${f[2]}-${f[1]}` : '';
  const dir = t(P.direccion).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50);
  return ['Parte', t(P.idParte), fecha, dir].filter(Boolean).join('_') + '.pdf';
}
