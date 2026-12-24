/** Informe personalizado en PDF: la hoja oficial de la Compañía con las estadísticas y textos elegidos. */
import type { jsPDF as JsPDF } from 'jspdf';
import { dibujar, type Trazo, type Trozo } from '../informe/dibujo';
import type { Informe, Seccion, SeccionDato } from '../informe/definicion';
import { escribir, escribirTotal, esNumero, partesDe, tipoCelda } from '../informe/formato';
import type { CifraInf, Contenido, Forma, TablaInf } from '../informe/tipos';
import { CW, crearHoja, W, type Hoja, type Libs } from './hoja';

/** Las tipografías estándar del PDF solo tienen los caracteres del alfabeto latino: lo demás (emojis, flechas) se quita. */
export function soloLatino(s: string): string {
  return s.replace(/\t/g, ' ').replace(/→/g, '>').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/−/g, '-').normalize('NFC').replace(/[^\n\x20-\x7e\u00a0-\u00ff–—‘’“”•…€™ŒœŠšŽžŸ]/gu, '').replace(/ {2,}/g, ' ').replace(/ +(?=[.,;:)])/g, '');
}
const T = soloLatino;

function pintar(doc: JsPDF, l: Trazo[], x: number, y: number) {
  l.forEach((t) => {
    if (t.t === 'rect') { if (t.f) doc.setFillColor(...t.f); if (t.b) { doc.setDrawColor(...t.b); doc.setLineWidth(0.4); } doc.rect(x + t.x, y + t.y, t.w, t.h, t.f && t.b ? 'FD' : t.f ? 'F' : 'S'); }
    else if (t.t === 'linea') { doc.setDrawColor(...t.c); doc.setLineWidth(t.g ?? 0.6); if (t.raya) doc.setLineDashPattern(t.raya, 0); doc.line(x + t.x1, y + t.y1, x + t.x2, y + t.y2); if (t.raya) doc.setLineDashPattern([], 0); }
    else if (t.t === 'punto') { doc.setFillColor(...t.f); doc.setDrawColor(...t.b); doc.setLineWidth(0.9); doc.circle(x + t.x, y + t.y, t.r, 'FD'); }
    else { doc.setFont('helvetica', t.n ? 'bold' : 'normal'); doc.setFontSize(t.tam); doc.setTextColor(...(t.c ?? [0, 0, 0])); doc.text(T(t.s), x + t.x, y + t.y, { align: t.a === 'c' ? 'center' : t.a === 'd' ? 'right' : 'left' }); }
  });
  doc.setTextColor(0); doc.setDrawColor(0); doc.setFillColor(255, 255, 255); doc.setLineWidth(0.6);
}

export interface PdfInforme { doc: JsPDF; /** Página en que empieza cada bloque. */ paginas: Record<string, number> }
export function pdfPersonalizado(libs: Libs, inf: Informe): PdfInforme {
  const h: Hoja = crearHoja(libs, { fechaTexto: T(inf.fecha), titulo: T(inf.titulo), bajada: inf.periodo }), doc = h.doc, paginas: Record<string, number> = {};
  const medir = (s: string, tam: number, n = false) => { doc.setFont('helvetica', n ? 'bold' : 'normal'); doc.setFontSize(tam); return doc.getTextWidth(T(s)); };
  const pagina = () => (doc.getCurrentPageInfo() as { pageNumber: number }).pageNumber;

  /** Texto en Times con saltos de línea propios; `alto` permite reservarlo antes. */
  function lineas(s: string, tam: number, estilo: 'normal' | 'bold' | 'italic' | 'bolditalic', w = CW): { l: string[]; alto: number; pintar: (x: number, centro?: boolean) => void } {
    doc.setFont('times', estilo); doc.setFontSize(tam);
    const l: string[] = doc.splitTextToSize(T(s), w), lh = tam * 1.25;
    return { l, alto: l.length * lh, pintar: (x, centro) => l.forEach((ln) => h.lienzo(lh, (d, _x, y) => { d.setFont('times', estilo); d.setFontSize(tam); d.setTextColor(0); d.text(ln, centro ? W / 2 : x, y, centro ? { align: 'center' } : undefined); })) };
  }
  const nota = (s: string) => { h.espacio(-6); lineas(s, 9.5, 'italic').pintar((W - CW) / 2); h.espacio(8); };

  function titulo(s: SeccionDato) {
    const num = `${s.n}.  `; doc.setFont('times', 'bold'); doc.setFontSize(11);
    const an = doc.getTextWidth(num), l: string[] = doc.splitTextToSize(T(s.titulo).toUpperCase(), CW - 14 - an), x0 = (W - CW) / 2 + 14;
    l.forEach((ln, i) => h.lienzo(14, (d, _x, y) => {
      d.setFont('times', 'bold'); d.setFontSize(11); if (!i) d.text(num, x0, y); d.text(ln, x0 + an, y);
      d.setLineWidth(0.7); d.line(x0 + an, y + 2, x0 + an + d.getTextWidth(ln), y + 2);
    }));
    if (s.aparte) { h.espacio(1); lineas(s.aparte, 9.5, 'italic', CW - 14).pintar(x0); h.espacio(5); } else h.espacio(6);
  }
  const altoTitulo = (s: SeccionDato) => 14 * Math.ceil(s.titulo.length / 44) + (s.aparte ? 18 : 6);

  // ── Cifras clave: tres por fila ──
  const COLS = 3, AC = CW / COLS;
  const filasCifras = (l: CifraInf[]) => Array.from({ length: Math.ceil(l.length / COLS) }, (_, i) => l.slice(i * COLS, i * COLS + COLS)).map((f) => {
    const c = f.map((k) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); const t: string[] = doc.splitTextToSize(T(k.t), AC - 14); doc.setFontSize(7.5); const d: string[] = k.d ? doc.splitTextToSize(T(k.d), AC - 14) : []; return { k, t, d }; });
    return { c, alto: 27 + Math.max(...c.map((x) => x.t.length * 10 + x.d.length * 9)) + 8 };
  });
  function cifras(l: CifraInf[]) {
    filasCifras(l).forEach((f, i) => h.lienzo(f.alto, (d, x, y) => {
      if (i) { d.setDrawColor(215); d.setLineWidth(0.5); d.line(x, y - 4, x + CW, y - 4); }
      f.c.forEach(({ k, t, d: det }, j) => {
        const xx = x + j * AC; let tam = 16; while (tam > 9 && medir(k.txt, tam, true) > AC - 12) tam--;
        d.setFont('helvetica', 'bold'); d.setFontSize(tam); d.setTextColor(20); d.text(T(k.txt), xx, y + 14);
        d.setFont('helvetica', 'normal'); d.setFontSize(8.5); d.text(t, xx, y + 26, { lineHeightFactor: 10 / 8.5 });
        d.setFontSize(7.5); d.setTextColor(95); if (det.length) d.text(det, xx, y + 26 + t.length * 10, { lineHeightFactor: 9 / 7.5 }); d.setTextColor(0);
      });
      d.setDrawColor(0);
    }));
    h.espacio(8);
  }

  /** Reparte el ancho según el peso de cada columna, sin que ninguna quede más angosta que la palabra más larga de su encabezado. */
  function anchos(t: TablaInf, tam: number): number[] {
    const peso = t.cols.map((c) => c.ancho ?? 1), suma = peso.reduce((s, p) => s + p, 0), total = Math.min(CW, suma * 64);
    const min = t.cols.map((c) => Math.max(...c.t.split(' ').map((p) => medir(p, tam - 0.5, true))) + 6), fija = new Set<number>();
    for (;;) {
      const libre = total - [...fija].reduce((s, i) => s + min[i], 0), sp = peso.reduce((s, p, i) => (fija.has(i) ? s : s + p), 0) || 1, corta = peso.findIndex((p, i) => !fija.has(i) && (p / sp) * libre < min[i]);
      if (corta < 0 || fija.size === peso.length) return peso.map((p, i) => (fija.has(i) ? min[i] : (p / sp) * libre));
      fija.add(corta);
    }
  }
  /** Alto aproximado de una tabla corta: se deja entera en una página. */
  const altoTabla = (t: TablaInf) => { const a = 34 + 14 * (t.filas.length + (t.total ? 1 : 0)); return a <= 340 ? a : 90; };
  function tabla(t: TablaInf) {
    const tam = t.cols.length > 8 ? 7.5 : 8.5, w = anchos(t, tam), st: Record<number, Record<string, unknown>> = {};
    t.cols.forEach((c, i) => { st[i] = { cellWidth: w[i], halign: c.k === '_p' ? 'center' : esNumero(c.tipo) ? 'right' : 'left', ...(c.k === '_p' ? { fontStyle: 'bold' } : {}), ...(i && !esNumero(c.tipo) && esNumero(t.cols[i - 1].tipo) && t.cols[i - 1].k !== '_p' ? { cellPadding: { top: 2.2, right: 2.2, bottom: 2.2, left: 7 } } : {}) }; });
    const body = t.filas.map((f) => t.cols.map((c) => T(escribir(f[c.k], tipoCelda(f, c)))));
    if (t.total) body.push(t.cols.map((c) => T(escribirTotal(t.total, c))));
    h.reservar(altoTabla(t));
    h.tabla({ head: t.cols.map((c) => T(c.t)), body, ancho: w.reduce((s, x) => s + x, 0), columnStyles: st, negritas: t.total ? [body.length - 1] : [], tam });
    h.espacio(10);
  }

  function trozos(c: Contenido): Trozo[] { return c.grafico ? dibujar(c.grafico, CW, medir) : []; }
  /** Un gráfico de hasta media página no se parte; uno más largo (rankings completos) sigue en la siguiente. */
  const altoGrafico = (l: Trozo[]) => { const a = l.reduce((s, t) => s + t.alto, 0); return a <= 380 ? a : l[0].alto; };
  /** Alto que debe quedar junto al título: el primer trozo del contenido. */
  function minimo(c: Contenido, forma: Forma): number {
    if (c.vacio) return 24;
    if (c.grupos) return 26 + (c.grupos[0] ? minimo(c.grupos[0].c, forma) : 0);
    const p = partesDe(c, forma);
    return p.cifras ? filasCifras(c.cifras!)[0]?.alto ?? 20 : p.grafico ? altoGrafico(trozos(c)) : p.tabla ? altoTabla(p.tabla) : 20;
  }
  function contenido(c: Contenido, forma: Forma) {
    if (c.vacio) { lineas(c.vacio, 10.5, 'italic').pintar((W - CW) / 2); h.espacio(12); return; }
    if (c.grupos) {
      c.grupos.forEach((g) => {
        h.reservar(26 + minimo(g.c, forma));
        lineas(g.titulo, 10.5, 'bold').pintar((W - CW) / 2); h.espacio(4); contenido(g.c, forma);
      });
      c.notas?.forEach(nota);
      return;
    }
    const p = partesDe(c, forma);
    if (p.cifras) { h.espacio(-8); cifras(c.cifras!); }
    if (p.grafico) { const l = trozos(c); if (l.length) h.reservar(altoGrafico(l)); l.forEach((t) => h.lienzo(t.alto, (d, x, y) => pintar(d, t.trazos, x, y - 8))); h.espacio(p.tabla ? 8 : 14); }
    if (p.tabla) { if (!p.grafico) h.espacio(-8); tabla(p.tabla); }
    c.notas?.forEach(nota);
  }
  const cabida = (s: Seccion | undefined): number => (!s ? 0 : s.tipo === 'texto' ? 40 : altoTitulo(s) + minimo(s.c, s.forma));

  if (inf.filtros.length) { h.espacio(-10); lineas('Filtros: ' + inf.filtros.join(' · '), 9.5, 'italic', CW - 60).pintar(0, true); h.espacio(14); }
  inf.secciones.forEach((s, i) => {
    if (s.pagina && i) h.saltoPagina();
    if (s.tipo === 'texto') {
      h.reservar((s.titulo ? 22 : 0) + (s.texto ? 44 : cabida(inf.secciones[i + 1])));
      paginas[s.id] = pagina();
      if (s.titulo) { lineas(s.titulo, 12.5, 'bold').pintar((W - CW) / 2); h.espacio(4); }
      T(s.texto).split(/\n+/).map((p) => p.trim()).filter(Boolean).forEach((p) => h.parrafo(p, { despues: 6 }));
      h.espacio(8); return;
    }
    h.reservar(cabida(s)); paginas[s.id] = pagina(); titulo(s); contenido(s.c, s.forma);
  });
  h.cerrar(inf.firmas.map(T));
  return { doc, paginas };
}
