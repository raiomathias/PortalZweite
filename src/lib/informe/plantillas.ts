/** Informes listos: con qué estadísticas y período parte cada uno, separados por tema. Se abren como cualquier informe y se pueden cambiar. */
import { estadistica } from './catalogo';
import { bloqueDe, defVacia, nuevoId, type BloqueDato, type DefInforme, type Periodo } from './definicion';
import type { Forma, Valores } from './tipos';

export const SECCIONES_PLANTILLA = [
  { id: 'general', texto: 'Generales y memoria', corto: 'Generales' }, { id: 'emergencias', texto: 'Emergencias y máquinas', corto: 'Emergencias' },
  { id: 'personas', texto: 'Asistencia y personas', corto: 'Personas' }, { id: 'guardias', texto: 'Guardias', corto: 'Guardias' },
] as const;
export type SeccionPlantilla = (typeof SECCIONES_PLANTILLA)[number]['id'];
export interface PuntoPartida { id: string; seccion: SeccionPlantilla; nombre: string; texto: string; periodo: Periodo; /** Hay que elegir a quién antes de abrirlo. */ pide?: 'una' | 'varias'; crear: (periodo?: Periodo | null, personas?: string[]) => DefInforme }

type Pieza = [dato: string, op?: Valores, forma?: Forma, extra?: Partial<Pick<BloqueDato, 'titulo' | 'periodo'>>];
const punto = (seccion: SeccionPlantilla, id: string, nombre: string, texto: string, k: string, titulo: string, l: Pieza[], pide?: 'una' | 'varias'): PuntoPartida => ({
  id, seccion, nombre, texto, periodo: { k }, pide,
  crear: (periodo, personas = []) => {
    const d = { ...defVacia(periodo ?? { k }), titulo };
    l.forEach(([dato, op, forma, extra]) => { const e = estadistica(dato)!; d.bloques.push({ ...bloqueDe(e, nuevoId(d.bloques), { ...op, ...(e.opciones.some((o) => o.tipo === 'personas') ? { personas } : {}) }, forma), ...extra }); });
    return d;
  },
});
const antes = (titulo: string) => ({ titulo: `${titulo}, un año antes`, periodo: { k: 'previo' } });

export const PUNTOS_PARTIDA: PuntoPartida[] = [
  punto('general', 'mensual', 'Resumen mensual', 'Partes, actos, máquinas, asistencia y guardias.', 'mes-anterior', 'Resumen mensual de actividades', [
    ['resumen.cifras'], ['resumen.tiempo', {}, 'grafico'], ['actos.ranking', {}, 'grafico'], ['maquinas.comparacion'], ['resumen.cuando'], ['top.ranking', { cuantos: '10' }], ['guardias.cifras'], ['guardias.personas', { cuantos: '10' }]]),
  punto('general', 'memoria', 'Memoria anual', 'El año completo: emergencias, máquinas, horas hombre, asistencia y guardias.', 'anio', 'Memoria anual', [
    ['resumen.cifras'], ['resumen.tiempo', {}, 'ambos'], ['actos.ranking', { cuantos: '20' }, 'ambos'], ['maquinas.comparacion', {}, 'ambos'], ['resumen.cuando'], ['horas.cifras'], ['horas.personas', { cuantos: '20' }],
    ['asistencia.categorias', {}, 'ambos'], ['top.ranking', { cuantos: '20' }], ['guardias.cifras'], ['guardias.tiempo', {}, 'grafico'], ['guardias.personas', { cuantos: '20' }]]),
  punto('general', 'comparacion', 'Comparación con el año anterior', 'Las mismas fechas de este período y de un año antes, una tras otra.', 'anio', 'Comparación con el año anterior', [
    ['resumen.cifras'], ['resumen.cifras', {}, undefined, antes('Cifras del período')], ['actos.ranking', {}, 'tabla'], ['actos.ranking', {}, 'tabla', antes('Ranking de actos')],
    ['maquinas.comparacion'], ['maquinas.comparacion', {}, undefined, antes('Comparación entre máquinas')], ['guardias.cifras'], ['guardias.cifras', {}, undefined, antes('Cifras de guardias')]]),
  punto('general', 'revision', 'Revisión de datos', 'Qué falta completar: datos de los partes, partes sin duración y noches sin guardia.', 'anio', 'Revisión de datos registrados', [
    ['resumen.calidad'], ['horas.faltan'], ['calendario.noches', { formato: 'noche' }, 'tabla']]),

  punto('emergencias', 'actos', 'Actos de servicio', 'Cuántos hubo de cada tipo, cómo evolucionaron y en qué días y horas.', 'anio', 'Informe de actos de servicio', [
    ['actos.cifras'], ['actos.ranking', { cuantos: '20' }, 'ambos'], ['actos.tiempo', {}, 'grafico'], ['actos.dia'], ['actos.franja']]),
  punto('emergencias', 'horarios', 'Días y horarios', 'A qué hora y qué día salimos más.', 'anio', 'Informe de horarios de salida', [
    ['horarios.cifras'], ['horarios.hora', {}, 'grafico'], ['horarios.franja', {}, 'ambos'], ['horarios.dia'], ['horarios.maquinas'], ['horarios.actos']]),
  punto('emergencias', 'maquinas', 'Uso de máquinas', 'Salidas de cada carro, a qué actos y con cuáles sale.', 'anio', 'Informe de uso de máquinas', [
    ['maquinas.comparacion', {}, 'ambos'], ['maquinas.tiempo', {}, 'grafico'], ['maquinas.actos'], ['maquinas.juntas', {}, 'ambos'], ['maquinas.dia'], ['maquinas.conductores']]),
  punto('emergencias', 'conductores', 'Conductores', 'Salidas por conductor en cada máquina y turnos como conductor de guardia.', 'anio', 'Informe de conductores', [
    ['maquinas.conductores', { cuantos: '0' }, 'tabla'], ['maquinas.conductores', { cuantos: '10' }, 'grafico', { titulo: 'Conductores con más salidas' }], ['guardias.ranking', { metrica: 'cond', cuantos: '20' }]]),
  punto('emergencias', 'partes', 'Partes y asistentes', 'Todos los partes, con quiénes asistieron a cada uno.', 'mes-anterior', 'Partes de emergencia del período', [
    ['resumen.cifras'], ['llamados.lista'], ['llamados.asistentes', { cuantos: '0' }]]),

  punto('personas', 'asistencia', 'Asistencia y horas', 'Horas hombre, ranking y personas sin asistencia.', 'anio', 'Informe de asistencia y horas hombre', [
    ['horas.cifras'], ['horas.tiempo', {}, 'ambos'], ['horas.personas', { cuantos: '0' }], ['top.ranking'], ['asistencia.categorias'], ['asistencia.sin']]),
  punto('personas', 'ranking', 'Ranking de voluntarios', 'Los 10 primeros en emergencias, horas hombre y guardias.', 'anio', 'Ranking de voluntarios', [
    ['top.ranking', { cuantos: '10' }, 'ambos', { titulo: 'Más asistencias a emergencias' }], ['horas.personas', { cuantos: '10' }, 'ambos', { titulo: 'Más horas hombre' }], ['guardias.ranking', { metrica: 'g', cuantos: '10' }, 'ambos', { titulo: 'Más guardias cumplidas' }]]),
  punto('personas', 'baja', 'Quiénes no están asistiendo', 'Personas sin asistencia y asistencia de cada voluntario.', '90', 'Control de asistencia', [
    ['asistencia.cifras'], ['asistencia.sin'], ['asistencia.personas', { orden: 'partes' }]]),
  punto('personas', 'ficha', 'Ficha de un voluntario', 'Horas, partes y guardias de la persona que elijas.', 'anio', 'Ficha de asistencia', [
    ['persona.cifras'], ['persona.meses', {}, 'grafico'], ['persona.comparacion'], ['persona.reparto', {}, 'ambos'], ['persona.guardias'], ['persona.partes']], 'una'),
  punto('personas', 'comparar', 'Comparar voluntarios', 'Dos o más personas lado a lado.', 'anio', 'Comparación entre voluntarios', [
    ['persona.lado', {}, 'tabla'], ['persona.lado', { medida: 'partes' }, 'grafico', { titulo: 'Partes asistidos' }], ['persona.lado', { medida: 'horas' }, 'grafico', { titulo: 'Horas hombre' }], ['persona.lado', { medida: 'g' }, 'grafico', { titulo: 'Guardias cumplidas' }]], 'varias'),
  punto('personas', 'canjes', 'Canjes', 'Participación de los confederados en partes y guardias.', 'anio', 'Informe de canjes', [
    ['canjes.cifras'], ['canjes.tiempo', {}, 'grafico'], ['canjes.personas'], ['canjes.actos', {}, 'grafico'], ['canjes.dias', {}, 'grafico']]),
  punto('personas', 'aspirantes', 'Aspirantes', 'Participación de los aspirantes en partes y guardias.', 'anio', 'Informe de aspirantes', [
    ['aspirantes.cifras'], ['aspirantes.tiempo', {}, 'grafico'], ['aspirantes.personas'], ['aspirantes.actos', {}, 'grafico'], ['aspirantes.dias', {}, 'grafico']]),

  punto('guardias', 'guardias', 'Guardias del mes', 'Cumplimiento, detalle por persona, listado y noches sin guardia.', 'mes-anterior', 'Informe de guardias', [
    ['guardias.cifras'], ['guardias.dias', {}, 'grafico'], ['guardias.personas'], ['calendario.lista'], ['calendario.noches']]),
  punto('guardias', 'cumplimiento', 'Cumplimiento de guardias', 'Quiénes cumplen, quiénes faltan y atrasos.', 'anio', 'Cumplimiento de guardias', [
    ['guardias.cifras'], ['guardias.personas', { orden: 'cumpl' }], ['guardias.ranking', { metrica: 'falla' }], ['guardias.ranking', { metrica: 'just' }], ['guardias.ranking', { metrica: 'atrMin' }]]),
  punto('guardias', 'noches', 'Noches sin guardia', 'Cuántas y cuáles noches quedaron sin guardia registrada.', 'anio', 'Noches sin guardia', [
    ['calendario.noches', { formato: 'mes' }, 'ambos'], ['calendario.noches', { formato: 'noche' }, 'tabla', { titulo: 'Detalle de las noches sin guardia' }]]),
  punto('guardias', 'jefes', 'Jefes y conductores de guardia', 'Quiénes han estado a cargo y listado de cada guardia.', 'anio', 'Jefes y conductores de guardia', [
    ['guardias.ranking', { metrica: 'jefe', cuantos: '0' }, 'ambos'], ['guardias.ranking', { metrica: 'cond', cuantos: '0' }, 'ambos'], ['calendario.lista']]),
  punto('guardias', 'evolucion', 'Evolución de las guardias', 'Cuántas se hacen, con cuántos integrantes y en qué días.', 'anio', 'Evolución de las guardias', [
    ['guardias.cifras'], ['guardias.tiempo', {}, 'ambos'], ['guardias.dotacion', {}, 'grafico'], ['guardias.dias', {}, 'ambos']]),
];
