/**
 * Historias dibujadas en canvas (1080 × 1920). El mismo dibujo sirve para verlas en pantalla y para
 * exportarlas como video («Descargar animación»): cada lámina es una función del tiempo, sin estado.
 */
export const ANCHO = 1080, ALTO = 1920, FPS = 30;
export const TITULO = '"Barlow Semi Condensed", "Arial Narrow", system-ui, sans-serif';
export const TEXTO = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
export const BLANCO = '#ffffff', ORO = '#f2c318';
/** Segundos extra de lectura al final de cada lámina, ya terminadas sus animaciones. */
export const LECTURA = 0.5;

export const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => 1 - Math.pow(1 - cl(t), 3);
/** Avance 0→1 (con desaceleración) de una animación que parte en `a` y dura `d` segundos. */
export const pr = (lt: number, a: number, d = 0.6) => ease((lt - a) / d);
const azar = (k: number) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export interface OpcTexto { f?: string; c?: string; a?: CanvasTextAlign; al?: number; dy?: number; ls?: number }

/** Utilidades de dibujo sobre un contexto 2D de 1080 × 1920. */
export class Pintor {
  constructor(readonly cx: CanvasRenderingContext2D, readonly escudo: HTMLImageElement | null) {}

  txt(s: string, x: number, y: number, o: OpcTexto = {}) {
    const { cx } = this;
    cx.save();
    cx.globalAlpha *= o.al ?? 1;
    cx.font = o.f ?? `600 44px ${TEXTO}`; cx.fillStyle = o.c ?? BLANCO; cx.textAlign = o.a ?? 'center'; cx.textBaseline = 'alphabetic';
    if ('letterSpacing' in cx) (cx as unknown as { letterSpacing: string }).letterSpacing = `${o.ls ?? 0}px`;
    cx.fillText(s, x, y + (o.dy ?? 0));
    cx.restore();
  }
  /** Texto que se achica hasta caber en `maxW`. */
  txtAjustado(s: string, x: number, y: number, maxW: number, peso: string, tam: number, familia: string, o: OpcTexto = {}) {
    this.cx.save(); let t = tam;
    for (; t > 20; t -= 2) { this.cx.font = `${peso} ${t}px ${familia}`; if (this.cx.measureText(s).width <= maxW) break; }
    this.cx.restore();
    this.txt(s, x, y, { ...o, f: `${peso} ${t}px ${familia}` });
  }
  /** Párrafo con saltos de línea; devuelve cuántas líneas usó. */
  parrafo(s: string, x: number, y: number, maxW: number, lh: number, o: OpcTexto & { f: string }) {
    const { cx } = this;
    cx.save(); cx.font = o.f;
    const lineas: string[] = []; let l = '';
    for (const p of s.split(' ')) { const t = l ? `${l} ${p}` : p; if (cx.measureText(t).width > maxW && l) { lineas.push(l); l = p; } else l = t; }
    lineas.push(l); cx.restore();
    lineas.forEach((ln, i) => this.txt(ln, x, y + i * lh, o));
    return lineas.length;
  }
  rect(x: number, y: number, w: number, h: number, r: number, c: string, al = 1) {
    if (w <= 0 || h <= 0) return;
    const { cx } = this;
    cx.save(); cx.globalAlpha *= al; cx.fillStyle = c; cx.beginPath();
    if (typeof cx.roundRect === 'function') cx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); else cx.rect(x, y, w, h);
    cx.fill(); cx.restore();
  }
  circulo(x: number, y: number, r: number, c: string, al = 1) {
    const { cx } = this;
    cx.save(); cx.globalAlpha *= al; cx.fillStyle = c; cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill(); cx.restore();
  }
  /** El escudo centrado en (x, y) con ancho `w`. */
  dibEscudo(x: number, y: number, w: number, al = 1) {
    const e = this.escudo; if (!e || !e.naturalWidth) return;
    const h = w * (e.naturalHeight / e.naturalWidth);
    this.cx.save(); this.cx.globalAlpha *= al; this.cx.drawImage(e, x - w / 2, y - h / 2, w, h); this.cx.restore();
  }
  /** Brasas que suben (deterministas: el video sale igual que la vista). */
  brasas(t: number, acento: string) {
    for (let k = 0; k < 34; k++) {
      const x = azar(k) * ANCHO, v = 40 + azar(k + 9) * 90, r = 2 + azar(k + 3) * 5;
      const y = ALTO + 40 - ((t * v + azar(k + 5) * ALTO * 1.3) % (ALTO + 80));
      this.circulo(x + Math.sin(t + k) * 18, y, r, k % 3 ? acento : BLANCO, 0.18 + 0.3 * Math.abs(Math.sin(t * 1.3 + k)));
    }
  }
}

/** Aparece subiendo 40 px: se esparce en las opciones de `txt`. */
export const sube = (lt: number, a: number, d = 0.6) => { const p = pr(lt, a, d); return { al: p, dy: (1 - p) * 40 }; };

export interface LaminaLienzo {
  /** Duración en segundos (sin contar `LECTURA`). */
  dur: number;
  /** Degradado vertical de fondo. */
  fondo: string[];
  acento: string;
  dib: (p: Pintor, lt: number) => void;
}

export interface Historia { laminas: LaminaLienzo[]; inicios: number[]; total: number; marca: string }

export function armarHistoria(laminas: LaminaLienzo[], marca: string): Historia {
  const inicios: number[] = []; let total = 0;
  for (const l of laminas) { inicios.push(total); total += l.dur + LECTURA; }
  return { laminas, inicios, total, marca };
}
export const indiceEn = (h: Historia, t: number) => { let i = 0; while (i < h.laminas.length - 1 && t >= h.inicios[i + 1]) i++; return i; };
export const durDe = (h: Historia, i: number) => h.laminas[i].dur + LECTURA;

function lamina(p: Pintor, h: Historia, i: number, lt: number, t: number) {
  const l = h.laminas[i], { cx } = p, g = cx.createLinearGradient(0, 0, 0, ALTO);
  l.fondo.forEach((c, k) => g.addColorStop(l.fondo.length === 1 ? 0 : k / (l.fondo.length - 1), c));
  cx.fillStyle = g; cx.fillRect(0, 0, ANCHO, ALTO);
  p.brasas(t, l.acento);
  l.dib(p, lt);
  p.txt(h.marca, ANCHO / 2, ALTO - 70, { f: `500 30px ${TEXTO}`, al: 0.55 });
}
/** Dibuja el cuadro del segundo `t`, con un cruce suave de 0,35 s entre láminas. */
export function dibujarCuadro(p: Pintor, h: Historia, t: number) {
  const i = indiceEn(h, t), lt = t - h.inicios[i];
  lamina(p, h, i, lt, t);
  if (i > 0 && lt < 0.35) { p.cx.save(); p.cx.globalAlpha = 1 - lt / 0.35; lamina(p, h, i - 1, durDe(h, i - 1), t); p.cx.restore(); }
}

/** Espera las fuentes y el escudo antes de dibujar en el canvas. */
export async function prepararLienzo(escudoUrl: string): Promise<HTMLImageElement> {
  const img = new Image(); img.src = escudoUrl;
  await Promise.all([
    ...['700 100px', '600 100px'].map((f) => document.fonts?.load(`${f} ${TITULO}`)),
    ...['400 40px', '500 40px', '600 40px'].map((f) => document.fonts?.load(`${f} ${TEXTO}`)),
    img.decode().catch(() => undefined),
  ].map((x) => Promise.resolve(x).catch(() => undefined)));
  return img;
}

// ── Video ──

const ceder = () => new Promise<void>((r) => setTimeout(r, 0));

/** MP4 H.264 cuadro a cuadro con WebCodecs (más rápido que tiempo real). */
async function videoMp4(h: Historia, escudo: HTMLImageElement, onAvance: (p: number) => void, parar: () => boolean): Promise<Blob> {
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
  let cfg: VideoEncoderConfig | undefined;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42E028']) {
    const s = await VideoEncoder.isConfigSupported({ codec, width: ANCHO, height: ALTO, bitrate: 8e6, framerate: FPS });
    if (s.supported) { cfg = s.config; break; }
  }
  if (!cfg) throw new Error('sin-h264');
  const lienzo = document.createElement('canvas'); lienzo.width = ANCHO; lienzo.height = ALTO;
  const p = new Pintor(lienzo.getContext('2d')!, escudo);
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: ANCHO, height: ALTO }, fastStart: 'in-memory' });
  let fallo: unknown = null;
  const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: (e) => { fallo = e; } });
  enc.configure(cfg);
  const n = Math.ceil(h.total * FPS);
  for (let i = 0; i < n; i++) {
    if (fallo) throw fallo;
    if (parar()) { enc.close(); throw new Error(CANCELADO); }
    dibujarCuadro(p, h, i / FPS);
    const fr = new VideoFrame(lienzo, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    enc.encode(fr, { keyFrame: i % (FPS * 2) === 0 }); fr.close();
    while (enc.encodeQueueSize > 6) await ceder();
    if (i % 8 === 0) { onAvance(i / n); await ceder(); }
  }
  await enc.flush(); muxer.finalize(); enc.close();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

/** Respaldo: graba el canvas en tiempo real con MediaRecorder (MP4 o WebM, según el navegador). */
function videoGrabado(h: Historia, escudo: HTMLImageElement, onAvance: (p: number) => void, parar: () => boolean): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof MediaRecorder === 'undefined') { reject(new Error('Este navegador no puede crear videos. Prueba con Chrome o Safari actualizados.')); return; }
    const tipo = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    if (!tipo) { reject(new Error('Este navegador no puede crear videos. Prueba con Chrome o Safari actualizados.')); return; }
    const lienzo = document.createElement('canvas'); lienzo.width = ANCHO; lienzo.height = ALTO;
    const p = new Pintor(lienzo.getContext('2d')!, escudo);
    dibujarCuadro(p, h, 0);
    const rec = new MediaRecorder(lienzo.captureStream(FPS), { mimeType: tipo, videoBitsPerSecond: 8e6 }), partes: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    rec.onstop = () => (parar() ? reject(new Error(CANCELADO)) : resolve(new Blob(partes, { type: tipo.split(';')[0] })));
    const t0 = performance.now(); rec.start();
    const paso = () => {
      const s = (performance.now() - t0) / 1000;
      dibujarCuadro(p, h, Math.min(s, h.total)); onAvance(s / h.total);
      if (s < h.total && !parar()) requestAnimationFrame(paso); else rec.stop();
    };
    requestAnimationFrame(paso);
  });
}

export const CANCELADO = 'cancelado';
/** `tiempoReal`: el navegador no codifica cuadro a cuadro y la grabación dura lo mismo que la animación. `parar` la corta. */
export async function crearVideo(h: Historia, escudo: HTMLImageElement, onAvance: (p: number, tiempoReal: boolean) => void, parar: () => boolean = () => false): Promise<Blob> {
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') {
    try { return await videoMp4(h, escudo, (p) => onAvance(p, false), parar); }
    catch (e) { if (e instanceof Error && e.message === CANCELADO) throw e; /* si no, se intenta grabando */ }
  }
  return videoGrabado(h, escudo, (p) => onAvance(p, true), parar);
}
export const extensionDe = (b: Blob) => (b.type.includes('mp4') ? 'mp4' : 'webm');
