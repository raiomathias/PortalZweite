/**
 * Gráficos del informe como lista de trazos (rectángulos, líneas, puntos y textos, en puntos tipográficos). El PDF los dibuja
 * como vectores y la vista en pantalla como SVG, así que siempre se ven igual. Las series se distinguen por claridad y trama,
 * no por el tono, para que también se lean impresas en blanco y negro.
 */
import { escala, nf } from '../estadisticas';
import type { EtiquetaTiempo } from '../estadisticasVistas';
import type { Grafico, SerieInf } from './tipos';

export type RGB = [number, number, number];
export type Trazo =
  | { t: 'rect'; x: number; y: number; w: number; h: number; f?: RGB; b?: RGB }
  | { t: 'linea'; x1: number; y1: number; x2: number; y2: number; c: RGB; g?: number; raya?: number[] }
  | { t: 'punto'; x: number; y: number; r: number; f: RGB; b: RGB }
  | { t: 'texto'; x: number; y: number; s: string; tam: number; a?: 'i' | 'c' | 'd'; n?: boolean; c?: RGB };
/** Parte de un gráfico que no se corta entre páginas. */
export interface Trozo { alto: number; trazos: Trazo[] }
export type Medir = (s: string, tam: number, negrita?: boolean) => number;

const TINTA: RGB = [30, 34, 40], GRIS: RGB = [95, 102, 112], EJE: RGB = [120, 128, 138], REJA: RGB = [222, 226, 231], OSCURO: RGB = [22, 66, 122], BLANCO: RGB = [255, 255, 255];
interface Tono { f: RGB; trama?: boolean }
/** Oscuro, claro, rayado y gris medio: cuatro series distinguibles sin color. */
const TONOS: Tono[] = [{ f: OSCURO }, { f: [173, 200, 232] }, { f: BLANCO, trama: true }, { f: [128, 132, 138] }];
const tono = (i: number) => TONOS[i % TONOS.length];

/** Rectángulo de una serie; el rayado se calcula línea a línea para no depender de recortes. */
function bloque(l: Trazo[], x: number, y: number, w: number, h: number, i: number) {
  if (h <= 0 || w <= 0) return;
  const t = tono(i);
  l.push({ t: 'rect', x, y, w, h, f: t.f, b: t.trama || i % TONOS.length === 1 ? OSCURO : undefined });
  if (!t.trama) return;
  for (let k = 3; k < w + h; k += 3) {
    const x1 = Math.min(k, w), y1 = k - x1, y2 = Math.min(k, h), x2 = k - y2;
    l.push({ t: 'linea', x1: x + x1, y1: y + y1, x2: x + x2, y2: y + y2, c: OSCURO, g: 0.5 });
  }
}
export function recortar(s: string, ancho: number, tam: number, medir: Medir, n = false): string {
  if (medir(s, tam, n) <= ancho) return s;
  let r = s; while (r.length > 1 && medir(r + '…', tam, n) > ancho) r = r.slice(0, -1);
  return r.trimEnd() + '…';
}
/** Leyenda en una o más filas; devuelve el alto que ocupa. */
function leyenda(l: Trazo[], nombres: string[], w: number, y: number, medir: Medir): number {
  let x = 0, yy = y;
  nombres.forEach((n, i) => {
    const an = 12 + medir(n, 8) + 14; if (x && x + an - 14 > w) { x = 0; yy += 13; }
    bloque(l, x, yy, 8, 8, i); l.push({ t: 'texto', x: x + 12, y: yy + 7, s: n, tam: 8, c: TINTA }); x += an;
  });
  return yy - y + 16;
}
/** Etiquetas del eje horizontal, saltando las que no caben; el año va debajo donde cambia. */
function ejeX(l: Trazo[], et: EtiquetaTiempo[], x0: number, paso: number, y: number, medir: Medir): number {
  const an = Math.max(...et.map((e) => medir(e.corta, 7.5))) + 6, salto = Math.max(1, Math.ceil(an / paso)), conAnio = et.some((e) => e.anio); let ultimo = -99;
  et.forEach((e, i) => {
    const x = x0 + paso * (i + 0.5);
    if (i % salto === 0) l.push({ t: 'texto', x, y: y + 10, s: e.corta, tam: 7.5, a: 'c', c: GRIS });
    if (e.anio && x - ultimo > 24) { l.push({ t: 'texto', x, y: y + 19, s: e.anio, tam: 7.5, a: 'c', n: true, c: GRIS }); ultimo = x; }
  });
  return conAnio ? 23 : 14;
}
/** Los conteos chicos no llevan medias unidades en el eje. */
const enteros = (e: ReturnType<typeof escala>, S: SerieInf[], max: number): ReturnType<typeof escala> => { if (e.step >= 1 || S.some((s) => s.v.some((v) => v != null && !Number.isInteger(v)))) return e; const n = Math.max(1, Math.ceil(max)); return { ...e, step: 1, n, mx: n }; };
const txtV = (v: number) => nf(v, v < 10 ? 1 : 0);

function columnas(g: Extract<Grafico, { tipo: 'columnas' | 'lineas' }>, w: number, medir: Medir): Trozo[] {
  const l: Trazo[] = [], n = g.etiquetas.length, S = g.series, juntas = g.tipo === 'columnas' && !g.apilado && S.length > 1, horas = g.tipo === 'columnas' && g.fmt === 'horas';
  const suma = (i: number) => S.reduce((s, x) => s + (x.v[i] ?? 0), 0);
  const max = g.tipo === 'columnas' && g.apilado ? Math.max(0, ...g.etiquetas.map((_, i) => suma(i))) : Math.max(0, ...S.flatMap((s) => s.v.map((v) => v ?? 0)));
  const e = enteros(escala(max), S, max), H = 128; let y0 = 4;
  if (S.length > 1) { if (g.tipo === 'lineas') y0 += leyendaLineas(l, S, w, medir); else y0 += leyenda(l, S.map((s) => s.n), w, 0, medir); }
  y0 += 8;
  const rot = Array.from({ length: e.n + 1 }, (_, i) => nf(i * e.step, e.step < 1 ? 1 : 0) + (horas ? ' h' : '')), xe = Math.max(...rot.map((r) => medir(r, 7.5))) + 6, W = w - xe, paso = W / n, Y = (v: number) => y0 + H - (v / e.mx) * H;
  rot.forEach((r, i) => { const y = Y(i * e.step); l.push({ t: 'linea', x1: xe, y1: y, x2: w, y2: y, c: i ? REJA : EJE, g: i ? 0.4 : 0.7 }, { t: 'texto', x: xe - 5, y: y + 2.6, s: r, tam: 7.5, a: 'd', c: GRIS }); });
  if (g.tipo === 'columnas') {
    const ab = Math.min(paso * (paso < 6 ? 0.9 : 0.68), juntas ? 40 : 30), rotular = (juntas ? n * S.length : n) <= 31;
    g.etiquetas.forEach((_, i) => {
      const cx = xe + paso * (i + 0.5);
      if (juntas) S.forEach((s, j) => { const v = s.v[i] ?? 0, a = ab / S.length, x = cx - ab / 2 + j * a; bloque(l, x, Y(v), a - 1, y0 + H - Y(v), j); if (rotular && v && medir(txtV(v), 7) < a + 5) l.push({ t: 'texto', x: x + (a - 1) / 2, y: Y(v) - 3, s: txtV(v), tam: 7, a: 'c', c: TINTA }); });
      else {
        let base = 0; S.forEach((s, j) => { const v = s.v[i] ?? 0; bloque(l, cx - ab / 2, Y(base + v), ab, Y(base) - Y(base + v), j); base += v; });
        if (rotular && base && medir(txtV(base), 7) <= paso + 1) l.push({ t: 'texto', x: cx, y: Y(base) - 3, s: txtV(base), tam: 7, a: 'c', c: TINTA });
      }
    });
  } else S.forEach((s, j) => {
    let a: [number, number] | null = null; const pts: Array<[number, number, number, number]> = [];
    s.v.forEach((v, i) => { if (v == null) { a = null; return; } const p: [number, number] = [xe + paso * (i + 0.5), Y(v)]; if (a) l.push({ t: 'linea', x1: a[0], y1: a[1], x2: p[0], y2: p[1], c: OSCURO, g: 1.2, raya: j ? [3, 2] : undefined }); a = p; pts.push([...p, v, S.some((o, k) => k !== j && (o.v[i] ?? -1) > v || (k < j && o.v[i] === v)) ? 11 : -5]); });
    if (n <= 60) pts.forEach(([x, y, v, dy]) => { l.push({ t: 'punto', x, y, r: 2, f: j ? BLANCO : OSCURO, b: OSCURO }); if (n <= 14) l.push({ t: 'texto', x, y: y + dy, s: nf(v), tam: 7, a: 'c', c: TINTA }); });
  });
  const pie = ejeX(l, g.etiquetas, xe, paso, y0 + H, medir);
  return [{ alto: y0 + H + pie + 6, trazos: l }];
}
function leyendaLineas(l: Trazo[], S: SerieInf[], w: number, medir: Medir): number {
  let x = 0; void w;
  S.forEach((s, j) => { l.push({ t: 'linea', x1: x, y1: 4, x2: x + 18, y2: 4, c: OSCURO, g: 1.2, raya: j ? [3, 2] : undefined }, { t: 'punto', x: x + 9, y: 4, r: 2, f: j ? BLANCO : OSCURO, b: OSCURO }, { t: 'texto', x: x + 23, y: 7, s: s.n, tam: 8, c: TINTA }); x += 23 + medir(s.n, 8) + 16; });
  return 16;
}

function multiples(g: Extract<Grafico, { tipo: 'multiples' }>, w: number, medir: Medir): Trozo[] {
  const C = 2, sep = 22, a = (w - sep) / C, H = 46, mx = Math.max(1, ...g.series.flatMap((s) => s.v.map((v) => v ?? 0))), n = g.etiquetas.length, r: Trozo[] = [];
  for (let k = 0; k < g.series.length; k += C) {
    const l: Trazo[] = [];
    g.series.slice(k, k + C).forEach((s, j) => {
      const x = j * (a + sep), paso = a / n, y = 16 + H, v = s.v.map((q) => q ?? 0), tot = nf(v.reduce((p, q) => p + q, 0)), m = Math.max(...v), im = v.indexOf(m);
      l.push({ t: 'texto', x, y: 8, s: recortar(s.n, a - medir(tot, 8, true) - 8, 8.5, medir, true), tam: 8.5, n: true, c: TINTA }, { t: 'texto', x: x + a, y: 8, s: tot, tam: 8, a: 'd', c: TINTA });
      l.push({ t: 'linea', x1: x, y1: y, x2: x + a, y2: y, c: EJE, g: 0.6 });
      v.forEach((q, i) => bloque(l, x + paso * i + paso * 0.14, y - (q / mx) * (H - 8), paso * 0.72, (q / mx) * (H - 8), 0));
      if (m) l.push({ t: 'texto', x: x + paso * (im + 0.5), y: y - (m / mx) * (H - 8) - 2, s: nf(m), tam: 6.5, a: 'c', c: TINTA });
      const et = (i: number) => g.etiquetas[i].corta + (g.etiquetas[i].anio ? ' ' + g.etiquetas[i].anio : '');
      l.push({ t: 'texto', x, y: y + 9, s: et(0), tam: 7, c: GRIS }); if (n > 1) l.push({ t: 'texto', x: x + a, y: y + 9, s: et(n - 1), tam: 7, a: 'd', c: GRIS });
    });
    r.push({ alto: 16 + H + 20, trazos: l });
  }
  return r;
}

function barras(g: Extract<Grafico, { tipo: 'barras' }>, w: number, medir: Medir): Trozo[] {
  const T = 8.5, F = 15, P = g.items.some((i) => i.puesto != null) ? 22 : 0, mx = Math.max(...g.items.map((i) => i.v), 0) || 1;
  const an = Math.min(w * 0.42, Math.max(...g.items.map((i) => medir(i.t, T)))) + 2, av = Math.max(...g.items.map((i) => medir(i.txt, T, true))), x = P + an + 8, W = w - x - av - 8;
  const filas = g.items.map((it): Trozo => {
    const l: Trazo[] = [], a = Math.max(it.v ? 0.8 : 0, (it.v / mx) * W);
    if (it.puesto != null) l.push({ t: 'texto', x: P - 6, y: 9.5, s: String(it.puesto), tam: T, a: 'd', n: true, c: GRIS });
    l.push({ t: 'texto', x: P, y: 9.5, s: recortar(it.t, an, T, medir), tam: T, c: TINTA });
    if (it.partes) { let q = x; it.partes.forEach((v, j) => { const b = (v / mx) * W; bloque(l, q, 2.5, b, 8, j); q += b; }); } else bloque(l, x, 2.5, a, 8, 0);
    l.push({ t: 'texto', x: x + a + 5, y: 9.5, s: it.txt, tam: T, n: true, c: TINTA });
    return { alto: F, trazos: l };
  });
  // Van siempre juntas la leyenda con las tres primeras filas, y las tres últimas entre sí.
  const cab: Trazo[] = [], y = g.leyenda ? leyenda(cab, g.leyenda, w, 0, medir) : 0, fin = filas.length > 6 ? filas.length - 3 : filas.length;
  return [juntar(filas.slice(0, 3), cab, y), ...filas.slice(3, fin), ...(fin < filas.length ? [juntar(filas.slice(fin))] : [])];
}
function juntar(l: Trozo[], trazos: Trazo[] = [], y = 0): Trozo { l.forEach((f) => { trazos.push(...f.trazos.map((t) => mover(t, 0, y))); y += f.alto; }); return { alto: y, trazos }; }
export function mover(t: Trazo, dx: number, dy: number): Trazo {
  return t.t === 'linea' ? { ...t, x1: t.x1 + dx, x2: t.x2 + dx, y1: t.y1 + dy, y2: t.y2 + dy } : { ...t, x: t.x + dx, y: t.y + dy };
}

function calor(g: Extract<Grafico, { tipo: 'calor' }>, w: number, medir: Medir): Trozo[] {
  const l: Trazo[] = [], F = g.filas.length > 14 ? 14 : 17, x = Math.min(w * 0.35, Math.max(...g.filas.map((f) => medir(f, 8.5)))) + 8, a = Math.min(96, (w - x) / g.cols.length), mx = Math.max(1, ...g.M.flat());
  g.cols.forEach((c, j) => l.push({ t: 'texto', x: x + a * (j + 0.5), y: 8, s: c, tam: 8, a: 'c', c: GRIS }));
  g.filas.forEach((f, i) => {
    const y = 13 + i * F; l.push({ t: 'texto', x: x - 7, y: y + F / 2 + 3, s: recortar(f, x - 8, 8.5, medir), tam: 8.5, a: 'd', c: TINTA });
    g.cols.forEach((_, j) => {
      const v = g.M[i][j] || 0, p = v ? 0.1 + 0.9 * (v / mx) : 0, k = (b: number, o: number) => Math.round(b + (o - b) * p);
      l.push({ t: 'rect', x: x + a * j + 0.6, y: y + 0.6, w: a - 1.2, h: F - 1.2, f: v ? [k(255, OSCURO[0]), k(255, OSCURO[1]), k(255, OSCURO[2])] : [246, 247, 249] });
      l.push({ t: 'texto', x: x + a * (j + 0.5), y: y + F / 2 + 3, s: v ? nf(v) : '–', tam: 8, a: 'c', n: p > 0.66, c: p > 0.66 ? BLANCO : v ? TINTA : [150, 155, 162] });
    });
  });
  return [{ alto: 13 + g.filas.length * F + 6, trazos: l }];
}

export function dibujar(g: Grafico, w: number, medir: Medir): Trozo[] {
  switch (g.tipo) {
    case 'columnas': case 'lineas': return g.etiquetas.length ? columnas(g, w, medir) : [];
    case 'multiples': return multiples(g, w, medir);
    case 'barras': return g.items.length ? barras(g, w, medir) : [];
    case 'calor': return calor(g, w, medir);
  }
}
/** Descripción para lectores de pantalla. */
export const TIPO_GRAFICO: Record<Grafico['tipo'], string> = { columnas: 'Gráfico de columnas', lineas: 'Gráfico de líneas', multiples: 'Gráficos de columnas por elemento', barras: 'Gráfico de barras', calor: 'Mapa de calor' };
