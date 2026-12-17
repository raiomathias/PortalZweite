import type { ResumenAnual } from '@/api/types';
import { ANCHO as W, BLANCO, ORO, pr, sube, TEXTO, TITULO, type LaminaLienzo, type Pintor } from '@/lib/video/lienzo';
import { fechaLarga, hm, iniciales, insignias, laminasDe, mesMax, MESES_CORTOS, mismaDupla, nf, primerNombre, tiposTop, type IdLamina } from './datos';

/**
 * «Tu año en la Segunda» dibujado en canvas para «Descargar animación». Replica las láminas de la historia
 * (mismos textos, colores y orden) con ilustraciones simplificadas.
 */
const NOMBRE_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const COLORES_TIPO = ['#ff7a45', '#ffb547', '#f2c318', '#ffe08a', 'rgba(255,255,255,.55)'];
const T2 = 'rgba(255,255,255,.78)', T3 = 'rgba(255,255,255,.55)';
const X0 = 90, MAXW = 900;

const FONDO: Record<IdLamina, { fondo: string[]; acento: string }> = {
  portada: { fondo: ['#14508f', '#0b2a52', '#061428'], acento: '#f2c318' },
  emergencias: { fondo: ['#5b0d0d', '#8f1515', '#2a0707'], acento: '#ffcf4a' },
  horas: { fondo: ['#0b2a52', '#123c73', '#071a33'], acento: '#f2c318' },
  tipos: { fondo: ['#3a1608', '#6e2a0c', '#1f0b04'], acento: '#ffb547' },
  guardias: { fondo: ['#1a1550', '#2a2470', '#0e0b33'], acento: '#b8b3ff' },
  mes: { fondo: ['#0b3a3a', '#0f5450', '#062424'], acento: '#f2c318' },
  compartidos: { fondo: ['#0d4a63', '#0b3550', '#061c2c'], acento: '#7fd6ff' },
  dupla: { fondo: ['#14508f', '#0b2a52', '#061428'], acento: '#f2c318' },
  insignias: { fondo: ['#2b5a2f', '#123a1d', '#08200f'], acento: '#f2c318' },
  resumen: { fondo: ['#123c73', '#0b2a52', '#2a0b0b'], acento: '#f2c318' },
};
const DUR: Record<IdLamina, number> = { portada: 4.5, emergencias: 5, horas: 5.5, tipos: 5, guardias: 5, mes: 5, compartidos: 5.5, dupla: 5, insignias: 5.5, resumen: 7 };

interface Bloque { eyebrow: string; cifra?: number; /** La cifra cuenta desde 0 (no en el año de la portada). */ cuenta?: boolean; sufijo?: string; unidad?: string; grande?: boolean; frase?: string }

/** Texto de la lámina, alineado a la izquierda en la parte baja (como en la historia). */
function bloque(p: Pintor, lt: number, acento: string, b: Bloque) {
  let y = 1150;
  p.txt(b.eyebrow.toUpperCase(), X0, y, { f: `700 44px ${TITULO}`, a: 'left', c: acento, ls: 4, ...sube(lt, 0.3) });
  if (b.cifra != null) {
    y += 270;
    const s = sube(lt, 0.42), v = b.cuenta === false ? String(b.cifra) : nf(Math.round(b.cifra * pr(lt, 0.45, 1.3)));
    p.txt(v, X0 - 6, y, { f: `700 300px ${TITULO}`, a: 'left', ...s });
    if (b.sufijo) {
      p.cx.save(); p.cx.font = `700 300px ${TITULO}`; const w = p.cx.measureText(b.cuenta === false ? String(b.cifra) : nf(b.cifra)).width; p.cx.restore();
      p.txt(b.sufijo, X0 + w + 14, y, { f: `700 114px ${TITULO}`, a: 'left', ...s });
    }
  }
  if (b.unidad) {
    y += b.grande ? 140 : 90;
    const n = p.parrafo(b.unidad, X0, y, MAXW, b.grande ? 118 : 80, { f: `700 ${b.grande ? 112 : 72}px ${TITULO}`, a: 'left', ...sube(lt, 0.54) });
    y += (n - 1) * (b.grande ? 118 : 80);
  }
  if (b.frase) p.parrafo(b.frase, X0, y + 86, MAXW - 40, 56, { f: `400 41px ${TEXTO}`, a: 'left', c: T2, ...sube(lt, 0.66) });
}

/** Cabecera de las láminas (no va en el resumen final). */
function cabecera(p: Pintor, r: ResumenAnual) {
  p.dibEscudo(130, 130, 80);
  p.txt(`Mi ${r.anio} en la Segunda`, 190, 122, { f: `600 40px ${TEXTO}`, a: 'left' });
  p.txtAjustado(`${r.nombre} · Clave ${r.clave}`, 190, 172, 800, '400', 34, TEXTO, { a: 'left', c: T2 });
}

function iniCirculo(p: Pintor, x: number, y: number, r: number, ini: string, fondo: string, al: number, tinta = BLANCO) {
  p.circulo(x, y, r, fondo, al);
  p.cx.save(); p.cx.globalAlpha = al; p.cx.strokeStyle = 'rgba(255,255,255,.85)'; p.cx.lineWidth = 6; p.cx.beginPath(); p.cx.arc(x, y, r, 0, Math.PI * 2); p.cx.stroke(); p.cx.restore();
  p.txt(ini, x, y + r * 0.36, { f: `700 ${Math.round(r * 0.95)}px ${TITULO}`, c: tinta, al });
}

// ── Ilustraciones (zona superior, ~260–1080) ──

function ilusEscudo(p: Pintor, lt: number) {
  const c = p.cx, cx = W / 2, cy = 640, a = pr(lt, 0.05, 0.8);
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, 420); g.addColorStop(0, 'rgba(242,195,24,.45)'); g.addColorStop(1, 'rgba(242,195,24,0)');
  c.save(); c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(cx, cy, 420, 0, Math.PI * 2); c.fill();
  c.translate(cx, cy); c.rotate(lt * 0.16); c.strokeStyle = 'rgba(242,195,24,.22)'; c.lineCap = 'round';
  for (let i = 0; i < 16; i++) { c.lineWidth = i % 2 ? 6 : 15; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -420); c.stroke(); c.rotate(Math.PI / 8); }
  c.restore();
  for (const lado of [1, -1]) for (let i = 0; i < 7; i++) {
    const ang = ((lado > 0 ? 82 - i * 15 : 98 + i * 15) * Math.PI) / 180, k = pr(lt, 0.3 + i * 0.07, 0.4);
    const x = cx + Math.cos(ang) * 312, y = cy + Math.sin(ang) * 312;
    c.save(); c.globalAlpha = k; c.translate(x, y); c.rotate(ang + Math.PI / 2 + (lado > 0 ? 0.49 : -0.49)); c.scale(k, k);
    c.fillStyle = i % 2 ? '#4fb56c' : '#3a9a57'; c.beginPath(); c.ellipse(0, 0, 45, 19, 0, 0, Math.PI * 2); c.fill(); c.restore();
  }
  p.dibEscudo(cx, cy + Math.sin(lt * 1.6) * 12, 390, a);
}

function ilusCarro(p: Pintor, lt: number) {
  const c = p.cx, s = 3.2, ox = W / 2 - 150 * s, oy = 300, a = pr(lt, 0.05, 0.6);
  c.save(); c.globalAlpha = a; c.translate(ox, oy); c.scale(s, s);
  const on = Math.floor(lt * 4) % 2 === 0;
  c.globalAlpha = a * 0.35; c.fillStyle = '#ff3b3b'; if (on) { c.beginPath(); c.arc(118, 62, 34, 0, 7); c.fill(); }
  c.fillStyle = '#4aa3ff'; if (!on) { c.beginPath(); c.arc(146, 62, 34, 0, 7); c.fill(); }
  c.globalAlpha = a;
  c.translate(0, Math.sin(lt * 18) * 1.5);
  const r = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  r(40, 88, 170, 70, '#c81e1e'); r(40, 132, 170, 8, '#f2c318');
  c.fillStyle = '#e02626'; c.beginPath(); c.moveTo(210, 102); c.lineTo(244, 102); c.lineTo(266, 130); c.lineTo(266, 158); c.lineTo(210, 158); c.fill();
  c.fillStyle = '#bfe3ff'; c.beginPath(); c.moveTo(218, 110); c.lineTo(242, 110); c.lineTo(257, 130); c.lineTo(218, 130); c.fill();
  r(54, 74, 140, 8, '#d9dde3'); r(110, 56, 14, 10, '#ff4d4d'); r(138, 56, 14, 10, '#4aa3ff');
  r(56, 98, 36, 24, '#a71616'); r(100, 98, 36, 24, '#a71616'); r(144, 98, 52, 24, '#a71616');
  c.translate(0, -Math.sin(lt * 18) * 1.5);
  c.fillStyle = '#1b1f26'; c.strokeStyle = '#5a6170'; c.lineWidth = 5;
  for (const x of [82, 168, 236]) { c.beginPath(); c.arc(x, 162, 17, 0, 7); c.fill(); c.stroke(); }
  r(0, 180, 300, 3, 'rgba(255,255,255,.2)');
  const d = (lt * 100) % 60; c.fillStyle = 'rgba(255,255,255,.55)';
  for (let i = -1; i < 7; i++) c.fillRect(i * 60 - d, 194, 30, 4);
  c.restore();
}

function ilusReloj(p: Pintor, lt: number, minutos: number) {
  const c = p.cx, cx = W / 2, cy = 640, R = 330, frac = Math.min(1, minutos / 60 / 500) * pr(lt, 0.2, 1.6);
  c.save(); c.lineCap = 'round'; c.lineWidth = 40;
  c.strokeStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
  c.strokeStyle = ORO; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.arc(cx, cy, R - 50, 0, 7); c.fill();
  for (let k = 0; k < 12; k++) { const g = (k / 12) * Math.PI * 2; p.circulo(cx + Math.cos(g) * (R - 90), cy + Math.sin(g) * (R - 90), k % 3 ? 7 : 12, BLANCO, 0.6); }
  c.strokeStyle = BLANCO; c.lineWidth = 16; const g1 = lt * 0.9 - Math.PI / 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(g1) * 190, cy + Math.sin(g1) * 190); c.stroke();
  c.strokeStyle = ORO; c.lineWidth = 10; const g2 = lt * 4 - Math.PI / 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(g2) * 240, cy + Math.sin(g2) * 240); c.stroke();
  c.restore(); p.circulo(cx, cy, 18, ORO);
}

function ilusTipos(p: Pintor, lt: number, r: ResumenAnual) {
  const tipos = tiposTop(r), max = Math.max(...tipos.map((t) => t.n), 1), y0 = 340, paso = 150;
  tipos.forEach((t, i) => {
    const y = y0 + i * paso, a = pr(lt, 0.2 + i * 0.12, 0.8);
    p.txt(t.acto, X0, y, { f: `500 44px ${TEXTO}`, a: 'left', al: a });
    p.txt(String(t.n), W - X0, y, { f: `700 56px ${TITULO}`, a: 'right', al: a });
    p.rect(X0, y + 24, MAXW, 30, 15, 'rgba(255,255,255,.12)', a);
    p.rect(X0, y + 24, (MAXW * t.n) / max * a, 30, 15, COLORES_TIPO[i] ?? COLORES_TIPO[4]);
  });
}

function ilusNoche(p: Pintor, lt: number, noches: number) {
  const cx = W / 2, cy = 600, a = pr(lt, 0.05, 0.8);
  for (let k = 0; k < 40; k++) {
    const x = 120 + ((k * 197) % 840), y = 280 + ((k * 131) % 640);
    p.circulo(x, y, 3 + (k % 3) * 2, BLANCO, a * (0.35 + 0.5 * Math.abs(Math.sin(lt * 2 + k))));
  }
  p.circulo(cx, cy, 230, '#f4f1d6', a);
  p.circulo(cx + 110, cy - 70, 210, '#2a2470', a);
  // Cuartel con ventanas encendidas.
  p.rect(cx - 280, 830, 560, 230, 12, '#151140', a); p.rect(cx - 300, 800, 600, 40, 8, '#0e0b33', a);
  for (let i = 0; i < 4; i++) p.rect(cx - 230 + i * 125, 880, 80, 60, 6, noches > 0 ? '#f2c318' : '#3a3580', a * (0.7 + 0.3 * Math.sin(lt * 3 + i)));
}

function ilusMeses(p: Pintor, lt: number, r: ResumenAnual) {
  const { i: iMax, n: nMax } = mesMax(r), base = 1000, alto = 560, paso = MAXW / 12;
  r.meses.forEach((m, i) => {
    const x = X0 + i * paso + 10, a = pr(lt, 0.1 + i * 0.05, 0.8), h = Math.max(10, (alto * m) / Math.max(nMax, 1) * a), max = i === iMax;
    p.rect(x, base - h, paso - 20, h, 12, max ? ORO : BLANCO, max ? 1 : 0.45);
    p.txt(MESES_CORTOS[i], x + (paso - 20) / 2, base + 50, { f: `${max ? 700 : 500} 32px ${TEXTO}`, c: max ? ORO : T3 });
    if (max) p.txt(String(m), x + (paso - 20) / 2, base - h - 24, { f: `700 52px ${TITULO}`, c: ORO, al: a });
  });
}

function ilusCompartidos(p: Pintor, lt: number, yo: string, otros: Array<{ ini: string; juntos: number }>) {
  const cx = W / 2, cy = 640, pos = [[cx, cy - 300], [cx - 300, cy + 200], [cx + 300, cy + 200]], c = p.cx;
  otros.forEach((o, i) => {
    const [x, y] = pos[i], a = pr(lt, 0.3 + i * 0.2, 0.6);
    c.save(); c.globalAlpha = a; c.setLineDash([18, 16]); c.lineDashOffset = -lt * 40; c.strokeStyle = 'rgba(127,214,255,.7)'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.restore();
    iniCirculo(p, x, y, i === 0 ? 110 : 90, o.ini, i === 0 ? '#1f7aa8' : '#16506e', a);
    p.txt(`${o.juntos}`, x, y + (i === 0 ? 170 : 150), { f: `700 46px ${TITULO}`, c: '#7fd6ff', al: a });
  });
  iniCirculo(p, cx, cy, 130, yo, ORO, pr(lt, 0.1, 0.6), '#1a1400');
}

function ilusDupla(p: Pintor, lt: number, yo: string, otro: string, juntos: number) {
  const cy = 600, a = pr(lt, 0.1, 0.7), sep = 220 * (0.6 + 0.4 * a);
  p.circulo(W / 2, cy, 330, 'rgba(242,195,24,.12)', a);
  iniCirculo(p, W / 2 - sep, cy, 160, yo, '#14508f', a);
  iniCirculo(p, W / 2 + sep, cy, 160, otro, '#c81e1e', a);
  const b = pr(lt, 0.7, 0.5);
  p.rect(W / 2 - 150, cy + 210, 300, 110, 55, ORO, b);
  p.txt(`${juntos} juntos`, W / 2, cy + 285, { f: `700 60px ${TITULO}`, c: '#1a1400', al: b });
}

function ilusInsignias(p: Pintor, lt: number, r: ResumenAnual) {
  insignias(r).forEach((x, k) => {
    const col = k % 2, fila = Math.floor(k / 2), cx = 300 + col * 480, cy = 400 + fila * 380, a = pr(lt, 0.15 + k * 0.12, 0.5);
    const s = x.ok ? 0.8 + 0.2 * a : 1;
    p.circulo(cx, cy, 110 * s, x.ok ? x.color : 'rgba(255,255,255,.12)', a);
    p.circulo(cx, cy, 80 * s, x.ok ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.15)', a);
    if (x.ok) p.txt('★', cx, cy + 28, { f: `700 80px ${TEXTO}`, al: a });
    else { // candado
      const c = p.cx; c.save(); c.globalAlpha = a; c.strokeStyle = T3; c.lineWidth = 9; c.beginPath(); c.arc(cx, cy - 8, 22, Math.PI, 0); c.stroke(); c.restore();
      p.rect(cx - 34, cy - 8, 68, 50, 10, T3, a);
    }
    p.txt(x.titulo, cx, cy + 170, { f: `700 44px ${TITULO}`, al: a * (x.ok ? 1 : 0.6) });
    p.txt(x.ok ? x.detalle : 'Aún no', cx, cy + 214, { f: `400 30px ${TEXTO}`, c: T3, al: a });
  });
}

function resumenFinal(p: Pintor, lt: number, r: ResumenAnual, enCurso: boolean) {
  const logradas = insignias(r).filter((x) => x.ok);
  const comp = (r.companeros?.length ? r.companeros : r.companero ? [r.companero] : []).slice(0, 3);
  const tipos = tiposTop(r, 3).filter((t) => t.acto !== 'Otros').slice(0, 3);
  const { i: iMax, n: nMax } = mesMax(r);
  p.dibEscudo(150, 190, 110, pr(lt, 0.05));
  p.txtAjustado(r.nombre, 230, 185, 760, '700', 64, TITULO, { a: 'left', ...sube(lt, 0.1) });
  p.txt(`Mi ${r.anio} en la Segunda · Clave ${r.clave}`, 230, 235, { f: `400 34px ${TEXTO}`, a: 'left', c: T2, ...sube(lt, 0.15) });
  const lista = (x: number, tit: string, items: string[], vacio: string, a: number) => {
    p.txt(tit.toUpperCase(), x, 380, { f: `700 34px ${TITULO}`, a: 'left', c: ORO, ls: 3, ...sube(lt, a) });
    if (!items.length) p.txt(vacio, x, 450, { f: `400 36px ${TEXTO}`, a: 'left', c: T3, ...sube(lt, a + 0.1) });
    items.forEach((it, i) => p.txtAjustado(`${i + 1}  ${it}`, x, 450 + i * 64, 420, '600', 38, TEXTO, { a: 'left', ...sube(lt, a + 0.1 + i * 0.1) }));
  };
  lista(X0, 'Más llamados con', comp.map((x) => x.nombre), 'Sin llamados compartidos', 0.4);
  lista(580, 'Lo que más atendiste', tipos.map((t) => `${t.acto} · ${t.n}`), 'Sin emergencias', 0.55);
  p.rect(X0, 660, MAXW, 3, 2, 'rgba(255,255,255,.2)', pr(lt, 0.7));
  const datos: Array<[string, string, string?]> = [['Emergencias', nf(r.emergencias)], ['Horas en terreno', `${nf(Math.round(r.minutos / 60))} h`],
    ['Guardias', nf(r.guardias), `${nf(r.noches)} ${r.noches === 1 ? 'noche' : 'noches'}`], ['Mes más intenso', nMax ? NOMBRE_MES[iMax][0].toUpperCase() + NOMBRE_MES[iMax].slice(1) : '—']];
  datos.forEach(([et, v, extra], i) => {
    const x = X0 + (i % 2) * 490, y = 760 + Math.floor(i / 2) * 230, a = 0.8 + i * 0.12;
    p.txt(et.toUpperCase(), x, y, { f: `700 34px ${TITULO}`, a: 'left', c: ORO, ls: 3, ...sube(lt, a) });
    p.txtAjustado(v, x, y + 110, 420, '700', 120, TITULO, { a: 'left', ...sube(lt, a + 0.1) });
    if (extra) p.txt(extra, x, y + 160, { f: `400 32px ${TEXTO}`, a: 'left', c: T2, ...sube(lt, a + 0.1) });
  });
  let y = 1300;
  if (r.dupla) {
    p.txt('DUPLA DEL AÑO', X0, y, { f: `700 34px ${TITULO}`, a: 'left', c: ORO, ls: 3, ...sube(lt, 1.4) });
    p.txtAjustado(r.dupla.nombre, X0, y + 70, MAXW, '700', 64, TITULO, { a: 'left', ...sube(lt, 1.5) });
    y += 140;
  }
  if (logradas.length) {
    let x = X0;
    logradas.forEach((ins, i) => {
      p.cx.save(); p.cx.font = `600 32px ${TEXTO}`; const w = p.cx.measureText(ins.titulo).width + 48; p.cx.restore();
      if (x + w > X0 + MAXW) { x = X0; y += 70; }
      const a = pr(lt, 1.6 + i * 0.1);
      p.rect(x, y - 10, w, 58, 29, 'rgba(242,195,24,.2)', a);
      p.txt(ins.titulo, x + w / 2, y + 30, { f: `600 32px ${TEXTO}`, c: ORO, al: a });
      x += w + 16;
    });
    y += 70;
  }
  p.parrafo(`Gracias por ${enCurso ? 'este' : 'un'} año de servicio, ${primerNombre(r.nombre)}.`, W / 2, Math.max(1640, y + 80), 880, 70, { f: `700 64px ${TITULO}`, c: ORO, ...sube(lt, 2) });
}

export function laminasVoluntario(r: ResumenAnual, enCurso: boolean): LaminaLienzo[] {
  return laminasDe(r).map((id) => {
    const { fondo, acento } = FONDO[id];
    const dib = (p: Pintor, lt: number) => {
      if (id !== 'resumen') cabecera(p, r);
      switch (id) {
        case 'portada': {
          const vacio = r.emergencias === 0 && r.guardias === 0;
          ilusEscudo(p, lt);
          bloque(p, lt, acento, { eyebrow: 'Segunda Compañía · Germania', cifra: r.anio, cuenta: false, unidad: r.nombre,
            frase: vacio ? `Todavía no hay emergencias ni guardias tuyas registradas en ${r.anio}.` : enCurso ? 'Un año de servicio en la Segunda. Esto es lo que llevas hasta el 30 de noviembre.' : 'Un año de servicio en la Segunda. Esto es lo que hiciste hasta el 30 de noviembre.' });
          break;
        }
        case 'emergencias': {
          const pct = r.totalCia ? Math.round((r.emergencias / r.totalCia) * 100) : 0;
          ilusCarro(p, lt);
          bloque(p, lt, acento, { eyebrow: 'Saliste a', cifra: r.emergencias, unidad: r.emergencias === 1 ? 'emergencia' : 'emergencias',
            frase: `Estuviste en ${pct}% de las ${nf(r.totalCia)} emergencias de la compañía ${enCurso ? 'hasta el 30 de noviembre' : 'hasta el 30 de noviembre'}.` });
          break;
        }
        case 'horas': {
          const h = Math.round(r.minutos / 60), dias = r.minutos / 1440;
          ilusReloj(p, lt, r.minutos);
          bloque(p, lt, acento, { eyebrow: 'Tiempo en emergencias', cifra: h >= 1 ? h : r.minutos, sufijo: h >= 1 ? 'h' : 'min',
            unidad: dias >= 1 ? `Equivale a ${nf(Math.round(dias * 10) / 10)} ${Math.round(dias * 10) === 10 ? 'día' : 'días'} sin parar` : 'de trabajo en terreno',
            frase: r.larga ? `La más larga fue un ${r.larga.tipo} el ${fechaLarga(r.larga.fecha)}: ${hm(r.larga.min)} desde la salida hasta el término.` : undefined });
          break;
        }
        case 'tipos': {
          const top = tiposTop(r)[0];
          ilusTipos(p, lt, r);
          bloque(p, lt, acento, { eyebrow: 'Lo que más atendiste', unidad: top.acto, grande: true, frase: `${top.n} ${top.n === 1 ? 'vez' : 'veces'}. Tu tipo de emergencia más frecuente del año.` });
          break;
        }
        case 'guardias': {
          const extra = [r.jefe ? `${r.jefe} como jefe` : '', r.conductor ? `${r.conductor} como conductor` : ''].filter(Boolean);
          ilusNoche(p, lt, r.noches);
          if (r.noches === 0) bloque(p, lt, acento, { eyebrow: 'Hiciste guardia', cifra: r.guardias, unidad: r.guardias === 1 ? 'vez' : 'veces', frase: `Turnos en el cuartel, listos para salir${extra.length ? `: ${extra.join(' y ')}` : ''}.` });
          else bloque(p, lt, acento, { eyebrow: 'Hiciste guardia nocturna', cifra: r.noches, unidad: r.noches === 1 ? 'noche' : 'noches',
            frase: `Mientras Puerto Montt dormía, el cuartel estaba listo para salir. En total sumaste ${r.guardias} ${r.guardias === 1 ? 'guardia' : 'guardias'}${extra.length ? `, ${extra.join(' y ')}` : ''}.` });
          break;
        }
        case 'mes': {
          const { i, n } = mesMax(r);
          ilusMeses(p, lt, r);
          bloque(p, lt, acento, { eyebrow: 'Tu mes más intenso', unidad: NOMBRE_MES[i][0].toUpperCase() + NOMBRE_MES[i].slice(1), grande: true, frase: `${n} ${n === 1 ? 'emergencia' : 'emergencias'} en un solo mes.` });
          break;
        }
        case 'compartidos': {
          const lista = (r.companeros?.length ? r.companeros : r.companero ? [r.companero] : []).slice(0, 3), c = lista[0];
          ilusCompartidos(p, lt, iniciales(r.nombre), lista.map((x) => ({ ini: iniciales(x.nombre), juntos: x.juntos })));
          bloque(p, lt, acento, { eyebrow: 'Más llamados compartidos', unidad: c.nombre, grande: true,
            frase: `Salieron juntos a ${c.juntos} ${c.juntos === 1 ? 'llamado' : 'llamados'}. Nadie compartió más emergencias contigo${lista.length > 1 ? `; le siguen ${lista.slice(1).map((x) => x.nombre).join(' y ')}` : ''}.` });
          break;
        }
        case 'dupla': {
          const d = r.dupla!;
          ilusDupla(p, lt, iniciales(r.nombre), iniciales(d.nombre), d.juntos);
          bloque(p, lt, acento, { eyebrow: 'Tu dupla del año', unidad: d.nombre, grande: true,
            frase: mismaDupla(r) ? `Compartieron ${d.juntos} llamados: es con quien más saliste y tú también eres su dupla.`
              : `Compartieron ${d.juntos} llamados. Las duplas se arman para toda la compañía, una por persona, y son las mismas para los dos.` });
          break;
        }
        case 'insignias': {
          const ins = insignias(r), logradas = ins.filter((x) => x.ok).length;
          ilusInsignias(p, lt, r);
          bloque(p, lt, acento, { eyebrow: 'Insignias', unidad: logradas ? `Ganaste ${logradas} de ${ins.length}` : `El ${r.anio + 1} es tuyo`,
            frase: logradas === ins.length ? 'Las ganaste todas. Un año para recordar.' : logradas ? 'Las que faltan quedan como desafío para el próximo año.' : `Este año no alcanzaste ninguna. Quedan como meta para el ${r.anio + 1}.` });
          break;
        }
        case 'resumen':
          resumenFinal(p, lt, r, enCurso);
          break;
      }
    };
    return { dur: DUR[id], fondo, acento, dib } satisfies LaminaLienzo;
  });
}
