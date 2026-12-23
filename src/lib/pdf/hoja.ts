/**
 * Hoja oficial de la Compañía para informes en PDF: tamaño oficio (612 × 936 pt), membrete arriba, pie con
 * dirección y sitio web, tipografía Times y tablas en grilla. Es el mismo formato de página que el «Informe PDF»
 * de Ayudantía (`informe.ts`, que no se toca para conservar su salida idéntica a la versión anterior).
 */
import type { jsPDF as JsPDF } from 'jspdf';
import type { UserOptions } from 'jspdf-autotable';
import { INFORME_ASSETS } from './informe-assets';

export const W = 612, H = 936, ML = 84, MR = 84, CW = W - ML - MR;
const HDR_Y = 30, BODY_TOP = 126, BODY_BOTTOM = 858, LH = 14.5;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export type AutoTable = (doc: JsPDF, o: UserOptions) => void;
export interface Libs { jsPDF: typeof JsPDF; autoTable: AutoTable }

/** Carga jsPDF y autoTable solo al usarlos. El paquete de autoTable es CommonJS: la función puede llegar anidada. */
export async function cargarLibs(): Promise<Libs> {
  const [{ jsPDF }, at] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const m = at as any;
  const autoTable = [m.default?.default, m.default, m.autoTable, m.default?.autoTable].find((x) => typeof x === 'function') as AutoTable | undefined;
  if (!autoTable) throw new Error('No se pudo cargar el generador de tablas del PDF.');
  return { jsPDF, autoTable };
}

/** «27 de noviembre de 2026». */
export function fechaLarga(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? +m[3] + ' de ' + MESES[+m[2] - 1] + ' de ' + m[1] : iso;
}
/** «27-11-2026». */
export function fechaCorta(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '—';
}
export const pct1 = (n: number, tot: number) => (tot ? n / tot * 100 : 0).toFixed(1).replace('.', ',') + '%';

export interface Encabezado {
  /** «Puerto Montt, 27 de Noviembre 2026». */
  fechaTexto: string;
  titulo: string;
  /** Línea bajo el título (p. ej. el período), centrada y en cursiva. */
  bajada?: string;
}
export interface Tabla {
  head: string[]; body: Array<Array<string | number>>; ancho?: number; centrada?: boolean;
  /** Azul suave de la Compañía (por defecto) o negro. */
  borde?: 'azul' | 'negro'; tam?: number;
  columnStyles?: Record<number, Record<string, unknown>>;
  /** Índices de fila del cuerpo que van en negrita (totales). */
  negritas?: number[];
  /** Índices de fila del cuerpo resaltadas en amarillo suave. */
  resaltadas?: number[];
  /** Encabezado oscuro con texto blanco. */
  cabeceraOscura?: boolean;
}

/** Documento con la hoja oficial. Al terminar, `cerrar(firmas)` dibuja firmas, membrete, pie y numeración. */
export function crearHoja(libs: Libs, enc: Encabezado) {
  const { jsPDF, autoTable } = libs;
  const doc = new jsPDF({ unit: 'pt', format: [W, H], compress: true });
  let y = BODY_TOP;

  const nuevaPagina = () => { doc.addPage([W, H]); y = BODY_TOP; };
  const hay = (h: number) => { if (y + h > BODY_BOTTOM) nuevaPagina(); };

  function parrafo(txt: string, o: { sangria?: number; primera?: number; despues?: number; tam?: number; negrita?: boolean } = {}) {
    const x = ML + (o.sangria || 0), w = CW - (o.sangria || 0);
    doc.setFont('times', o.negrita ? 'bold' : 'normal'); doc.setFontSize(o.tam || 11);
    const prim = o.primera || 0; let lines: string[];
    if (prim) {
      const l0: string = doc.splitTextToSize(txt, w - prim)[0] || '';
      lines = [l0].concat(doc.splitTextToSize(txt.slice(l0.length).replace(/^\s+/, ''), w));
    } else lines = doc.splitTextToSize(txt, w);
    hay(Math.min(lines.length, 3) * LH);
    lines.forEach((ln, i) => {
      if (y + LH > BODY_BOTTOM) nuevaPagina();
      const ind = i === 0 ? prim : 0;
      if (i < lines.length - 1 && ln.indexOf(' ') > 0) doc.text(ln, x + ind, y, { align: 'justify', maxWidth: w - ind });
      else doc.text(ln, x + ind, y);
      y += LH;
    });
    y += o.despues == null ? 8 : o.despues;
  }
  /** «1.  ASISTENCIAS:» subrayado (sin subrayar el número), como el informe de Ayudantía. */
  function titulo(txt: string) {
    hay(60);
    doc.setFont('times', 'bold'); doc.setFontSize(11);
    doc.text(txt, ML + 14, y);
    const num = txt.match(/^\d+\.\s*/);
    const w = doc.getTextWidth(txt.replace(/^\d+\.\s*/, '')), x0 = ML + 14 + doc.getTextWidth(num ? num[0] : '');
    doc.setLineWidth(0.7); doc.line(x0, y + 2, x0 + w, y + 2);
    y += 22;
  }
  function subtitulo(txt: string) {
    hay(70);
    doc.setFont('times', 'bold'); doc.setFontSize(10.5);
    doc.text(txt, ML, y);
    doc.setLineWidth(0.7); doc.line(ML, y + 2, ML + doc.getTextWidth(txt), y + 2);
    y += 16;
  }
  /** Pares «Etiqueta: valor» en dos columnas. */
  function datos(pares: Array<[string, string]>) {
    doc.setFontSize(10.5);
    const col = CW / 2, filas = Math.ceil(pares.length / 2);
    hay(filas * 16 + 6);
    pares.forEach(([k, v], i) => {
      const x = ML + (i % 2) * col, yy = y + Math.floor(i / 2) * 16;
      doc.setFont('times', 'bold'); doc.text(k + ':', x, yy);
      const kw = doc.getTextWidth(k + ': ');
      doc.setFont('times', 'normal');
      doc.text(doc.splitTextToSize(v || '—', col - kw - 8)[0] || '', x + kw, yy);
    });
    y += filas * 16 + 6;
  }
  function tabla(t: Tabla) {
    const tw = t.ancho || CW, m = (W - tw) / 2;
    const lineColor: number | [number, number, number] = t.borde === 'negro' ? 0 : [142, 170, 219];
    hay(40);
    autoTable(doc, {
      startY: y, head: [t.head], body: t.body.map((f) => f.map((c) => String(c))), theme: 'grid', tableWidth: tw,
      margin: { top: BODY_TOP, bottom: H - BODY_BOTTOM, left: t.centrada === false ? ML : m, right: t.centrada === false ? W - ML - tw : m },
      styles: { font: 'helvetica', fontSize: t.tam || 8.5, cellPadding: 2.2, lineColor, lineWidth: 0.5, textColor: 20, valign: 'middle', overflow: 'linebreak' },
      headStyles: t.cabeceraOscura ? { fillColor: [20, 30, 50], textColor: 255, fontStyle: 'bold', halign: 'center', fontSize: (t.tam || 8.5) - 0.5 }
        : { fillColor: [235, 235, 235], textColor: 20, fontStyle: 'bold', halign: 'center', fontSize: (t.tam || 8.5) - 0.5 },
      columnStyles: t.columnStyles, rowPageBreak: 'avoid', showHead: 'everyPage',
      didParseCell: (d: any) => {
        if (d.section !== 'body') return;
        if (t.negritas?.includes(d.row.index)) d.cell.styles.fontStyle = 'bold';
        if (t.resaltadas?.includes(d.row.index)) d.cell.styles.fillColor = [255, 242, 204];
      },
    } as UserOptions);
    y = (doc as any).lastAutoTable.finalY + 16;
  }
  const espacio = (n: number) => { y += n; };
  /** Pasa a la página siguiente si no quedan `n` puntos, para no separar un título de su contenido. */
  const reservar = (n: number) => hay(Math.min(n, BODY_BOTTOM - BODY_TOP));
  /** Dibuja algo propio de `alto` puntos en la posición actual (en otra página si no cabe) y avanza. */
  const lienzo = (alto: number, pintar: (doc: JsPDF, x: number, y: number) => void) => { hay(alto); pintar(doc, ML, y); y += alto; };
  const saltoPagina = () => { if (y > BODY_TOP) nuevaPagina(); };

  // ── Fecha y título ──
  doc.setFont('times', 'normal'); doc.setFontSize(11);
  doc.text(enc.fechaTexto, ML, y); y += 30;
  doc.setFont('times', 'bold'); doc.setFontSize(12);
  const tl: string[] = doc.splitTextToSize(enc.titulo, CW);
  tl.forEach((ln, i) => {
    doc.text(ln, W / 2, y, { align: 'center' });
    const tw = doc.getTextWidth(ln); doc.setLineWidth(0.8); doc.line(W / 2 - tw / 2, y + 2, W / 2 + tw / 2, y + 2);
    y += i < tl.length - 1 ? 16 : 0;
  });
  if (enc.bajada) { y += 18; doc.setFont('times', 'italic'); doc.setFontSize(10.5); doc.text(enc.bajada, W / 2, y, { align: 'center' }); }
  y += 28;

  /** Firmas en blanco (0 a 3), membrete y pie en todas las páginas y «Página x de n» si hay más de una. */
  function cerrar(firmas: string[]): JsPDF {
    const fs = firmas.map((f) => f.trim()).filter(Boolean).slice(0, 3);
    if (fs.length) {
      hay(120); y += 60;
      doc.setLineWidth(0.6); doc.setDrawColor(40);
      const ancho = fs.length === 3 ? 130 : 150;
      const xs = fs.length === 1 ? [W / 2 - ancho / 2] : fs.length === 2 ? [ML + 30, ML + CW - 30 - ancho] : [ML, W / 2 - ancho / 2, ML + CW - ancho];
      fs.forEach((f, i) => {
        doc.line(xs[i], y, xs[i] + ancho, y);
        doc.setFont('times', 'bold'); doc.setFontSize(10.5);
        doc.text(doc.splitTextToSize(f.toUpperCase(), ancho + 20), xs[i] + ancho / 2, y + 15, { align: 'center' });
      });
    }
    const A = INFORME_ASSETS, n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      if (A && A.membrete) doc.addImage(A.membrete, 'JPEG', ML, HDR_Y, CW, CW * A.membreteH / A.membreteW, 'membrete', 'FAST');
      doc.setDrawColor(0); doc.setLineWidth(0.6); doc.line(ML, H - 62, W - MR, H - 62);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(0);
      doc.text('San Felipe Nº122 – fono 65-2252888', W / 2, H - 46, { align: 'center' });
      doc.setTextColor(5, 99, 193);
      doc.textWithLink('www.segundapuertomontt.cl', W / 2, H - 33, { align: 'center', url: 'http://www.segundapuertomontt.cl' });
      const lw = doc.getTextWidth('www.segundapuertomontt.cl'); doc.setDrawColor(5, 99, 193); doc.setLineWidth(0.5); doc.line(W / 2 - lw / 2, H - 31, W / 2 + lw / 2, H - 31);
      doc.setTextColor(0); doc.setDrawColor(0);
      if (n > 1) { doc.setFontSize(8); doc.setTextColor(110); doc.text('Página ' + i + ' de ' + n, W - MR, H - 68, { align: 'right' }); doc.setTextColor(0); }
    }
    return doc;
  }

  return { doc, parrafo, titulo, subtitulo, datos, tabla, espacio, reservar, lienzo, saltoPagina, cerrar };
}
export type Hoja = ReturnType<typeof crearHoja>;
