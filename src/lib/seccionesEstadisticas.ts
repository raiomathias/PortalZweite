/** Secciones de Estadísticas: las usan el índice lateral y el catálogo del informe personalizado, para que siempre coincidan. */
export const BASE_ESTADISTICAS = '/admin/estadisticas';
export interface Vista { id: string; /** Título de la pantalla y nombre en el índice. */ texto: string; /** Nombre en la segunda fila de pestañas del celular. */ corto?: string; /** Solo en el catálogo de informes: su pantalla está en otra parte del panel. */ soloInforme?: boolean }
export interface Grupo { id: string; texto: string; corto?: string; vistas: Vista[] }
/**
 * Índice de Estadísticas: cinco grupos, uno por pregunta (cuánto, cuántas horas, qué emergencias, quiénes, guardias).
 * Los informes en PDF no son una estadística: quedan aparte y también en «Exportar». Las rutas de cada vista no cambian.
 */
export const GRUPOS: Grupo[] = [
  { id: 'resumen', texto: 'Resumen', vistas: [{ id: 'resumen', texto: 'Resumen' }] },
  { id: 'horas', texto: 'Horas hombre', corto: 'Horas', vistas: [{ id: 'horas', texto: 'Horas hombre' }] },
  { id: 'emergencias', texto: 'Emergencias', vistas: [
    { id: 'actos', texto: 'Actos de servicio', corto: 'Actos' }, { id: 'maquinas', texto: 'Máquinas' }, { id: 'horarios', texto: 'Horarios' }, { id: 'llamados', texto: 'Asistencia por llamado', corto: 'Por llamado' },
  ] },
  { id: 'personas', texto: 'Personas', vistas: [
    { id: 'persona', texto: 'Por persona' }, { id: 'top', texto: 'Ranking' }, { id: 'asistencia', texto: 'Asistencia general', corto: 'Asistencia' }, { id: 'canjes', texto: 'Canjes' }, { id: 'aspirantes', texto: 'Aspirantes' },
  ] },
  { id: 'guardias', texto: 'Guardias', vistas: [{ id: 'guardias', texto: 'Indicadores' }, { id: 'calendario', texto: 'Calendario', soloInforme: true }] },
];
export const PDFS: Vista = { id: 'pdfs', texto: 'Informes en PDF' };
export const PLANTILLAS: Vista = { id: 'informe', texto: 'Plantillas e informes' };
/** Títulos que necesitan más contexto que su nombre en el índice. */
export const TITULOS: Record<string, string> = { guardias: 'Indicadores de guardias', top: 'Ranking de asistencia', informe: 'Plantillas e informes' };
/** Grupos con las vistas que tienen pantalla en Estadísticas. El calendario de guardias está en Panel admin › Guardias. */
export const GRUPOS_NAV: Grupo[] = GRUPOS.map((g) => ({ ...g, vistas: g.vistas.filter((v) => !v.soloInforme) }));
/** Como se lee en el índice lateral: los grupos de una sola vista van juntos en «General». */
export const INDICE: Array<{ texto: string; vistas: Vista[] }> = [
  { texto: 'General', vistas: GRUPOS.filter((g) => g.vistas.length === 1).map((g) => g.vistas[0]) },
  ...GRUPOS.filter((g) => g.vistas.length > 1).map((g) => ({ texto: g.texto, vistas: g.vistas })),
];
