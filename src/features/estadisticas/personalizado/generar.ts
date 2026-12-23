import { prepararInforme, type DefInforme, type Informe } from '@/lib/informe/definicion';
import type { DatosStats } from '@/lib/estadisticas';
import { fechaHoyTexto } from '@/lib/pdf/informe';

export const armar = (def: DefInforme, datos: DatosStats, hoy: string): Informe => prepararInforme(def, datos, hoy, fechaHoyTexto());

/** PDF del informe y la página en que empieza cada bloque. Las librerías se descargan recién aquí. */
export async function pdfDe(def: DefInforme, datos: DatosStats, hoy: string): Promise<{ blob: Blob; paginas: Record<string, number>; informe: Informe }> {
  const [{ cargarLibs }, { pdfPersonalizado }] = await Promise.all([import('@/lib/pdf/hoja'), import('@/lib/pdf/personalizado')]);
  const libs = await cargarLibs(), informe = armar(def, datos, hoy), r = pdfPersonalizado(libs, informe);
  return { blob: r.doc.output('blob') as Blob, paginas: r.paginas, informe };
}
export async function excelDe(def: DefInforme, datos: DatosStats, hoy: string): Promise<{ blob: Blob; informe: Informe }> {
  const { generarXlsx } = await import('@/lib/informe/excel'), informe = armar(def, datos, hoy);
  return { blob: await generarXlsx(informe), informe };
}
export async function archivoDe(i: Informe, ext: 'pdf' | 'xlsx'): Promise<string> {
  const { nombreArchivo } = await import('@/lib/pdf/reportes');
  return nombreArchivo(i.titulo.slice(0, 80), i.desde, i.hasta).replace(/\.pdf$/, '.' + ext);
}
