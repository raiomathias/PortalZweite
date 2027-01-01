export const BASE_ESTADISTICAS = '/admin/estadisticas';
export interface Vista { id: string; /** Nombre en la fila de vistas. */ texto: string; /** Título de la pantalla, si dice más que el nombre. */ titulo?: string }
export interface Grupo { id: string; texto: string; vistas: Vista[] }

/** Navegación de Estadísticas: cinco entradas, una por pregunta. Solo Emergencias e Informes tienen más de una vista. */
export const GRUPOS: Grupo[] = [
  { id: 'resumen', texto: 'Resumen', vistas: [{ id: 'resumen', texto: 'Resumen' }] },
  { id: 'emergencias', texto: 'Emergencias', vistas: [
    { id: 'llamados', texto: 'Partes', titulo: 'Partes y quiénes asistieron' }, { id: 'actos', texto: 'Actos', titulo: 'Actos de servicio' }, { id: 'maquinas', texto: 'Máquinas' }, { id: 'horarios', texto: 'Horarios' },
  ] },
  { id: 'personas', texto: 'Personas', vistas: [{ id: 'personas', texto: 'Personas' }] },
  { id: 'guardias', texto: 'Guardias', vistas: [{ id: 'guardias', texto: 'Guardias' }] },
  { id: 'informes', texto: 'Informes', vistas: [{ id: 'pdfs', texto: 'Listos en PDF', titulo: 'Informes en PDF' }, { id: 'informe', texto: 'Plantillas', titulo: 'Plantillas e informe propio' }] },
];

/** Catálogo del informe personalizado («Agregar estadísticas»): es más detallado que la navegación. */
export const INDICE: Array<{ texto: string; vistas: Vista[] }> = [
  { texto: 'General', vistas: [{ id: 'resumen', texto: 'Resumen' }, { id: 'horas', texto: 'Horas hombre' }] },
  { texto: 'Emergencias', vistas: [{ id: 'actos', texto: 'Actos de servicio' }, { id: 'maquinas', texto: 'Máquinas' }, { id: 'horarios', texto: 'Horarios' }, { id: 'llamados', texto: 'Asistencia por llamado' }] },
  { texto: 'Personas', vistas: [{ id: 'persona', texto: 'Por persona' }, { id: 'top', texto: 'Ranking' }, { id: 'asistencia', texto: 'Asistencia general' }, { id: 'canjes', texto: 'Canjes' }, { id: 'aspirantes', texto: 'Aspirantes' }] },
  { texto: 'Guardias', vistas: [{ id: 'guardias', texto: 'Indicadores' }, { id: 'calendario', texto: 'Calendario' }] },
];
