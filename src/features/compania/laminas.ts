import type { ResumenCia } from '@/api/types';
import { fechaLarga, hm, nf, primerNombre } from '@/features/perfil/resumen/datos';
import { ANCHO as W, BLANCO, ORO, pr, sube, TEXTO, TITULO, type LaminaLienzo, type Pintor } from '@/lib/video/lienzo';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'];
const T2 = 'rgba(255,255,255,.78)', T3 = 'rgba(255,255,255,.55)';
const COLOR_CARRO = ['#e0352b', ORO, '#9fc3ff', '#7fe0c4', '#ffb08a', '#d6b8ff'];

/** «Vargas A. Agustín S.» → «Agustín Vargas»; «Von Freeden M. Vicente I.» → «Vicente Von Freeden». */
export function nombreCorto(nombre: string): string {
  const m = /^(.+?)\s+\p{Lu}\.\s/u.exec(nombre);
  return m ? `${primerNombre(nombre)} ${m[1]}` : nombre.trim();
}
/** Índices del máximo (todos los empatados). */
const maximos = (v: number[]) => { const m = Math.max(...v, 0); return m > 0 ? v.flatMap((x, i) => (x === m ? [i] : [])) : []; };
const ytxt = (l: string[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`);
const may = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function ceja(p: Pintor, s: string, y: number, lt: number, c = ORO) {
  p.txt(s.toUpperCase(), W / 2, y, { f: `700 40px ${TITULO}`, c, ls: 5, ...sube(lt, 0.05) });
}

/** Láminas de «La Segunda en <año>». Las que no tienen datos se omiten. */
export function laminasCia(r: ResumenCia, enCurso: boolean): LaminaLienzo[] {
  const L: LaminaLienzo[] = [];
  const horas = Math.round(r.minutos / 60);

  L.push({ dur: 4.5, fondo: ['#14508f', '#0b2a52', '#061428'], acento: ORO, dib(p, lt) {
    const a = pr(lt, 0.1, 0.9);
    p.dibEscudo(W / 2, 560, 330 * (0.82 + 0.18 * a), a);
    ceja(p, '2ª Compañía «Germania» · Puerto Montt', 900, lt);
    p.txt('La Segunda', W / 2, 1080, { f: `700 150px ${TITULO}`, ...sube(lt, 0.7) });
    p.txt(`en ${r.anio}`, W / 2, 1290, { f: `700 240px ${TITULO}`, c: ORO, ...sube(lt, 0.9) });
    p.txt('Un año de llamados, carros y voluntarios', W / 2, 1410, { f: `500 44px ${TEXTO}`, ...sube(lt, 1.2) });
    if (enCurso && r.hasta) p.txt(`Datos al ${fechaLarga(r.hasta)}`, W / 2, 1700, { f: `500 32px ${TEXTO}`, al: 0.55 * pr(lt, 1.5) });
  } });

  if (r.total > 0) L.push({ dur: 5, fondo: ['#8f1515', '#5b0d0d', '#2a0707'], acento: '#ffcf4a', dib(p, lt) {
    ceja(p, 'Este año salimos a', 330, lt, '#ffcf4a');
    p.txt(nf(Math.round(r.total * pr(lt, 0.3, 1.6))), W / 2, 640, { f: `700 320px ${TITULO}`, c: '#ffcf4a', ...sube(lt, 0.2) });
    p.txt(r.total === 1 ? 'emergencia' : 'emergencias', W / 2, 760, { f: `700 96px ${TITULO}`, ...sube(lt, 0.4) });
    // Un punto por llamado (hasta 500).
    const n = Math.min(r.total, 500), cols = 25, paso = 32, x0 = W / 2 - ((cols - 1) * paso) / 2, vis = n * pr(lt, 0.5, 2);
    for (let k = 0; k < vis; k++) {
      const fresco = Math.min(1, (vis - k) / 25);
      p.circulo(x0 + (k % cols) * paso, 900 + Math.floor(k / cols) * paso, 10, fresco < 1 ? '#ffcf4a' : BLANCO, 0.35 + 0.6 * fresco);
    }
    const porDia = r.total / 365;
    p.txt(porDia >= 1 ? 'Más de una por día' : `Una cada ${Math.round(1 / porDia)} días`, W / 2, 1600, { f: `700 64px ${TITULO}`, ...sube(lt, 2.4) });
    if (r.diaPeak && r.diaPeak.n > 1) p.parrafo(`El ${fechaLarga(r.diaPeak.fecha)} salimos ${r.diaPeak.n} veces en un solo día`, W / 2, 1680, 860, 54, { f: `500 40px ${TEXTO}`, c: T2, ...sube(lt, 2.7) });
  } });

  if (r.minutos > 0) L.push({ dur: 5, fondo: ['#123c73', '#0b2a52', '#071a33'], acento: '#7fd6c4', dib(p, lt) {
    const ac = '#7fd6c4';
    ceja(p, 'En terreno sumamos', 330, lt, ac);
    const cx = W / 2, cy = 720, R = 260, a = pr(lt, 0.3, 1.8), c = p.cx;
    c.save(); c.lineWidth = 44; c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = ac; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + a * Math.PI * 2 * 0.94); c.stroke(); c.restore();
    for (let k = 0; k < 12; k++) { const g = (k / 12) * Math.PI * 2; p.circulo(cx + Math.cos(g) * 200, cy + Math.sin(g) * 200, 5, BLANCO, 0.35 * a); }
    p.txt(nf(Math.round(horas * a)), cx, cy + 60, { f: `700 220px ${TITULO}`, ...sube(lt, 0.2) });
    p.txt(horas === 1 ? 'hora' : 'horas', cx, cy + 140, { f: `700 64px ${TITULO}`, c: ac, ...sube(lt, 0.4) });
    p.txt(`${nf(r.minutos)} minutos, de la salida al término`, W / 2, 1150, { f: `500 42px ${TEXTO}`, ...sube(lt, 1.6) });
    if (r.larga) {
      p.rect(140, 1270, 800, 330, 36, 'rgba(255,255,255,.08)', pr(lt, 2.2, 0.7));
      p.txt('LA EMERGENCIA MÁS LARGA', W / 2, 1350, { f: `700 36px ${TITULO}`, c: ac, ls: 4, ...sube(lt, 2.3) });
      p.txt(hm(r.larga.min), W / 2, 1485, { f: `700 130px ${TITULO}`, ...sube(lt, 2.5) });
      p.txt(`${r.larga.tipo} · ${fechaLarga(r.larga.fecha)}`, W / 2, 1555, { f: `500 42px ${TEXTO}`, c: T2, ...sube(lt, 2.7) });
    }
  } });

  if (r.tipos.length) L.push({ dur: 5.5, fondo: ['#6e2a0c', '#3a1608', '#1f0b04'], acento: '#ffb547', dib(p, lt) {
    const ac = '#ffb547', max = r.tipos[0].n;
    ceja(p, `${r.tipos.length === 1 ? 'El llamado' : `Los ${r.tipos.length} llamados`} más salidos`, 330, lt, ac);
    p.txt('¿A qué salimos?', W / 2, 470, { f: `700 112px ${TITULO}`, ...sube(lt, 0.2) });
    r.tipos.forEach((t, i) => {
      const y = 640 + i * 190, a = 0.6 + i * 0.3, s = sube(lt, a), b = pr(lt, a + 0.1, 1);
      p.txt(t.acto, 120, y, { f: `700 90px ${TITULO}`, a: 'left', c: i === 0 ? ac : BLANCO, ...s });
      p.txt(nf(Math.round(t.n * b)), 960, y, { f: `700 72px ${TITULO}`, a: 'right', ...s });
      p.rect(120, y + 30, 840, 34, 17, 'rgba(255,255,255,.1)', s.al);
      p.rect(120, y + 30, (840 * t.n) / max * b, 34, 17, i === 0 ? ac : BLANCO, s.al * (i === 0 ? 1 : 0.8));
    });
    const suma = r.tipos.reduce((a, t) => a + t.n, 0);
    if (r.tipos.length > 1) p.parrafo(`Entre los ${r.tipos.length} suman ${nf(suma)} de ${nf(r.total)} llamados (${Math.round((suma / r.total) * 100)} %)`, W / 2, 1640, 860, 54, { f: `500 42px ${TEXTO}`, ...sube(lt, 2.4) });
  } });

  if (r.carros.length) L.push({ dur: 5.5, fondo: ['#5b0d0d', '#3a0808', '#1c0605'], acento: ORO, dib(p, lt) {
    ceja(p, 'Salidas por carro', 330, lt);
    p.txt('Nuestros carros', W / 2, 470, { f: `700 112px ${TITULO}`, ...sube(lt, 0.2) });
    const n = r.carros.length, max = r.carros[0].n, base = 1330, alto = 640, ancho = Math.min(220, 820 / n - 30), paso = 880 / n;
    r.carros.forEach((c, i) => {
      const x = 100 + paso * (i + 0.5), a = 0.5 + i * 0.25, b = pr(lt, a, 1.2), h = (alto * c.n) / max * b, col = COLOR_CARRO[i % COLOR_CARRO.length];
      p.rect(x - ancho / 2, base - h, ancho, h, 28, col);
      p.txt(nf(Math.round(c.n * b)), x, base - h - 30, { f: `700 ${n > 4 ? 60 : 80}px ${TITULO}`, al: pr(lt, a) });
      p.txtAjustado(c.unidad, x, base + 90, paso - 16, '700', 76, TITULO, { c: col, ...sube(lt, a) });
    });
    p.rect(100, base, 880, 4, 2, 'rgba(255,255,255,.3)');
    const tot = r.carros.reduce((a, c) => a + c.n, 0);
    p.txt(`${nf(tot)} salidas de carros en el año`, W / 2, 1600, { f: `700 60px ${TITULO}`, ...sube(lt, 2) });
  } });

  if (r.top.length) L.push({ dur: 6, fondo: ['#2b5a2f', '#123a1d', '#08200f'], acento: ORO, dib(p, lt) {
    ceja(p, 'Los que más salieron', 330, lt);
    p.txt(`Top ${r.top.length} de voluntarios`, W / 2, 470, { f: `700 104px ${TITULO}`, ...sube(lt, 0.2) });
    const max = r.top[0].n;
    r.top.forEach((v, i) => {
      const y = 620 + i * 210, a = 0.6 + i * 0.35, s = sube(lt, a), b = pr(lt, a + 0.1, 1);
      p.circulo(160, y + 20 + s.dy, 54, i === 0 ? ORO : 'rgba(255,255,255,.14)', s.al);
      p.txt(String(i + 1), 160, y + 44, { f: `700 68px ${TITULO}`, c: i === 0 ? '#1a1400' : BLANCO, ...s });
      p.txtAjustado(nombreCorto(v.nombre), 250, y + 12, 560, '600', 54, TEXTO, { a: 'left', ...s });
      p.txt(`Clave ${v.clave}`, 250, y + 62, { f: `500 32px ${TEXTO}`, a: 'left', c: T3, ...s });
      p.txt(nf(Math.round(v.n * b)), 960, y + 44, { f: `700 80px ${TITULO}`, a: 'right', c: ORO, ...s });
      p.rect(250, y + 90, 710, 10, 5, 'rgba(255,255,255,.1)', s.al);
      p.rect(250, y + 90, (710 * v.n) / max * b, 10, 5, ORO, s.al);
    });
    p.txt('emergencias atendidas en el año', W / 2, 1720, { f: `500 36px ${TEXTO}`, c: T3, ...sube(lt, 2.5) });
  } });

  const mMax = maximos(r.meses), dMax = maximos(r.dias), hMax = maximos(r.horas);
  if (mMax.length) L.push({ dur: 5.5, fondo: ['#0f5450', '#0b3a3a', '#062424'], acento: '#7fe0ff', dib(p, lt) {
    const ac = '#7fe0ff', max = r.meses[mMax[0]], base = 1130, alto = 420, ini = 'EFMAMJJASOND';
    ceja(p, 'El ritmo del año', 330, lt, ac);
    const titulo = mMax.length === 1 ? `${may(MESES[mMax[0]])} fue el mes más intenso` : `${may(ytxt(mMax.map((i) => MESES[i])))}: los meses más intensos`;
    p.parrafo(titulo, W / 2, 460, 900, 104, { f: `700 96px ${TITULO}`, ...sube(lt, 0.2) });
    const mesActual = enCurso && r.hasta ? Number(r.hasta.slice(5, 7)) - 1 : -1;
    r.meses.forEach((n, i) => {
      const x = 131 + i * 70, b = pr(lt, 0.6 + i * 0.07, 0.9), h = Math.max(6, (alto * n) / max * b), pico = mMax.includes(i), futuro = mesActual >= 0 && i > mesActual;
      p.rect(x, base - h, 48, h, 12, pico ? ac : BLANCO, futuro ? 0.15 : i === mesActual ? 0.35 : pico ? 1 : 0.55);
      p.txt(ini[i] + (i === mesActual ? '*' : ''), x + 24, base + 50, { f: `600 32px ${TEXTO}`, c: T2 });
      if (pico) p.txt(String(Math.round(n * b)), x + 24, base - h - 20, { f: `700 56px ${TITULO}`, c: ac, al: b });
    });
    const fila = (y: number, et: string, val: string, a: number) => {
      p.rect(120, y, 840, 150, 28, 'rgba(255,255,255,.08)', pr(lt, a));
      p.txt(et.toUpperCase(), 160, y + 55, { f: `700 32px ${TITULO}`, a: 'left', c: ac, ls: 3, ...sube(lt, a) });
      p.txtAjustado(val, 160, y + 118, 770, '600', 46, TEXTO, { a: 'left', ...sube(lt, a + 0.1) });
    };
    if (dMax.length) fila(1270, dMax.length === 1 ? 'Día más movido' : 'Días más movidos', `${may(ytxt(dMax.map((i) => DIAS[i])))} · ${r.dias[dMax[0]]} llamados`, 1.9);
    if (hMax.length) fila(1450, hMax.length === 1 ? 'Hora más movida' : 'Horas más movidas', `${ytxt(hMax.map((h) => `${String(h).padStart(2, '0')}:00`))} · ${r.horas[hMax[0]]} llamados${hMax.length > 1 ? ' cada una' : ''}`, 2.2);
    if (mesActual >= 0) p.txt(`* ${MESES[mesActual]} en curso`, W / 2, 1700, { f: `500 30px ${TEXTO}`, c: T3, al: pr(lt, 2.5) });
  } });

  if (r.asistencias > 0) L.push({ dur: 5, fondo: ['#6b4a0c', '#3d2a06', '#150d02'], acento: ORO, dib(p, lt) {
    ceja(p, 'La gente detrás', 330, lt);
    p.txt(nf(Math.round(r.asistencias * pr(lt, 0.3, 1.6))), W / 2, 620, { f: `700 250px ${TITULO}`, c: ORO, ...sube(lt, 0.2) });
    p.txt('asistencias a emergencias', W / 2, 720, { f: `600 52px ${TEXTO}`, ...sube(lt, 0.4) });
    const celdas: Array<[string, string]> = [[nf(r.voluntarios), 'voluntarios distintos salieron'],
      [(r.asistencias / Math.max(r.total, 1)).toLocaleString('es-CL', { maximumFractionDigits: 1 }), 'voluntarios por llamado, en promedio']];
    celdas.forEach(([n, et], i) => {
      const x = 120 + i * 440, y = 900, s = sube(lt, 0.9 + i * 0.3);
      p.rect(x, y + s.dy, 400, 380, 36, 'rgba(255,255,255,.08)', s.al);
      p.txt(n, x + 200, y + 180, { f: `700 150px ${TITULO}`, ...s });
      p.parrafo(et, x + 200, y + 260, 340, 46, { f: `500 36px ${TEXTO}`, c: T2, ...s });
    });
  } });

  L.push({ dur: 7, fondo: ['#123c73', '#0b2a52', '#2a0b0b'], acento: ORO, dib(p, lt) {
    p.dibEscudo(W / 2, 200, 130, pr(lt, 0.05));
    p.txt(`La Segunda · ${r.anio}`, W / 2, 400, { f: `700 92px ${TITULO}`, ...sube(lt, 0.15) });
    const lista = (x: number, tit: string, items: string[], a: number) => {
      p.txt(tit.toUpperCase(), x, 520, { f: `700 34px ${TITULO}`, a: 'left', c: ORO, ls: 3, ...sube(lt, a) });
      items.forEach((it, i) => p.txtAjustado(`${i + 1}  ${it}`, x, 590 + i * 62, 420, '600', 38, TEXTO, { a: 'left', ...sube(lt, a + 0.1 + i * 0.1) }));
    };
    lista(110, 'Más salidas', r.top.slice(0, 3).map((t) => nombreCorto(t.nombre)), 0.4);
    lista(640, 'Más llamados', r.tipos.slice(0, 3).map((t) => t.acto), 0.6);
    p.rect(110, 800, 860, 3, 2, 'rgba(255,255,255,.2)', pr(lt, 0.8));
    const datos: Array<[string, string]> = [['Emergencias', nf(r.total)], ['Horas en terreno', nf(horas)], ['Asistencias', nf(r.asistencias)],
      ['Voluntarios', nf(r.voluntarios)], ['Mes más intenso', mMax.length ? may(MESES[mMax[0]]) : '—'], ['Carro más salido', r.carros[0]?.unidad ?? '—']];
    datos.forEach(([et, v], i) => {
      const x = 110 + (i % 2) * 530, y = 900 + Math.floor(i / 2) * 210, a = 1 + i * 0.15;
      p.txt(et.toUpperCase(), x, y, { f: `700 34px ${TITULO}`, a: 'left', c: ORO, ls: 3, ...sube(lt, a) });
      p.txtAjustado(v, x, y + 105, 440, '700', 110, TITULO, { a: 'left', ...sube(lt, a + 0.1) });
    });
    p.parrafo(`Gracias a cada voluntario por ${enCurso ? 'este' : 'un'} año de servicio.`, W / 2, 1600, 880, 70, { f: `700 64px ${TITULO}`, c: ORO, ...sube(lt, 2.2) });
  } });
  return L;
}
