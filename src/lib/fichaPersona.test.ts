/** Ficha individual de personal: cálculos sobre los datos de ejemplo (`docs/ui-mock`) y su PDF. */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StatsDatos } from '@/api/types';
import { prep } from './estadisticas';
import {
  comparar, filtrarFicha, guardiaCreadaPor, guardiasPersona, guardiasRegistradas, hayRegistros, partesAsistidos, partesRegistrados,
  rangoEfectivo, resumenPersona, type Periodo,
} from './fichaPersona';
import { horasDePersona } from './estadisticasVistas';
import { txtHoras } from './horasHombre';
import type { Libs } from './pdf/hoja';
import { pdfFichaPersona } from './pdf/reportes';

const RPC = createRequire(import.meta.url)('../../docs/ui-mock/rpc.js') as { handle: (n: string) => StatsDatos };
const crudo = RPC.handle('pd_admin_stats_datos');
const d = prep(crudo);
const P: Periodo = { desde: '2026-01-01', hasta: '2026-11-27' };
const F = filtrarFicha(d, P);
const clave = Object.keys(d.P).find((c) => F.partes.some((p) => p.as.some((a) => a[0] === c)) && F.guardias.some((g) => g.i.some((r) => r[0] === c)))!;

describe('período', () => {
  it('el rango de los textos no pasa de hoy y sobrevive a un año sin datos', () => {
    const anio = { desde: '2026-01-01', hasta: '2026-12-31' };
    expect(rangoEfectivo(filtrarFicha(d, anio), anio, '2026-11-27')).toEqual({ desde: '2026-01-01', hasta: '2026-11-27' });
    const nuevo = { desde: '2027-01-01', hasta: '2027-12-31' };
    expect(rangoEfectivo(filtrarFicha(d, nuevo), nuevo, '2027-01-01')).toEqual({ desde: '2027-01-01', hasta: '2027-01-01' });
  });
  it('excluye partes de prueba y respeta las fechas', () => {
    expect(F.partes.every((p) => !p.p && p.f >= P.desde && p.f <= P.hasta)).toBe(true);
    const todo = filtrarFicha(d, { desde: '', hasta: '' });
    expect(rangoEfectivo(todo, { desde: '', hasta: '' }, '2026-12-18').desde).toBe([...todo.partes, ...todo.guardias].map((x) => x.f).sort()[0]);
  });
});

describe('listas de la persona', () => {
  it('partes asistidos: solo donde figura, de más reciente a más antiguo', () => {
    const l = partesAsistidos(F, d, clave);
    expect(l.length).toBe(F.partes.filter((p) => p.as.some((a) => a[0] === clave)).length);
    expect(l.map((x) => x.f)).toEqual(l.map((x) => x.f).slice().sort().reverse());
  });
  it('guardias con su estado', () => {
    const l = guardiasPersona(F, clave);
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((g) => g.est.length > 0)).toBe(true);
  });
  it('registros: partes por clave y guardias por nombre o clave', () => {
    expect(hayRegistros(d)).toBe(true);
    const rep = crudo.partes.find((p) => p.r && p.r !== 'sin-clave' && d.P[p.r])!.r!;
    expect(partesRegistrados(F, d, rep).every((p) => F.partes.find((x) => x.id === p.id)!.r === rep)).toBe(true);
    const g = d.guardias.find((x) => x.cp && !x.x)!;
    const autor = Object.keys(d.P).find((c) => d.P[c].n === g.cp)!;
    expect(guardiaCreadaPor(g, d, autor)).toBe(true);
    expect(guardiaCreadaPor({ ...g, cp: '  ' + autor + ' ' }, d, autor)).toBe(true);
    expect(guardiaCreadaPor({ ...g, cp: 'Importación Excel' }, d, autor)).toBe(false);
    expect(guardiasRegistradas(filtrarFicha(d, { desde: '', hasta: '' }), d, autor).length).toBeGreaterThan(0);
  });
  it('sin datos de registro (SQL sin aplicar)', () => {
    const viejo = prep({ ...crudo, partes: crudo.partes.map(({ r: _r, ...p }) => p), guardias: crudo.guardias.map(({ cp: _c, ...g }) => g) });
    expect(hayRegistros(viejo)).toBe(false);
    expect(partesRegistrados(filtrarFicha(viejo, P), viejo, clave)).toEqual([]);
  });
});

describe('comparación con la Compañía', () => {
  it('puesto y promedios coherentes', () => {
    const k = comparar(F, d, clave);
    expect(k.n).toBe(partesAsistidos(F, d, clave).length);
    expect(k.puesto).toBeGreaterThanOrEqual(1);
    expect(k.puesto).toBeLessThanOrEqual(k.de);
    expect(k.puestoCat).toBeLessThanOrEqual(k.deCat);
    expect(k.max).toBeGreaterThanOrEqual(k.n);
    expect(k.promCia).toBeGreaterThan(0);
  });
  it('el que más fue queda primero', () => {
    const top = Object.keys(d.P).map((c) => [c, comparar(F, d, c).n] as const).sort((a, b) => b[1] - a[1])[0];
    expect(comparar(F, d, top[0]).puesto).toBe(1);
  });
  it('resumen de la persona: los meses suman el total, también sin actividad', () => {
    const r = resumenPersona(F, d, clave), g = r.guardias;
    expect(r.partes).toBe(partesAsistidos(F, d, clave).length);
    expect(r.meses.reduce((s, m) => s + m.llamado + m.cuartel, 0)).toBe(r.partes);
    expect(r.meses.reduce((s, m) => s + m.cuartel, 0)).toBe(r.cuartel);
    expect(r.meses.reduce((s, m) => s + m.nocturnas + m.diurnas, 0)).toBe(g.gd + g.gn);
    expect(r.meses.map((m) => m.mes)).toEqual(Array.from({ length: 11 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`));
    const vacio = filtrarFicha(d, { desde: '2031-01-01', hasta: '2031-01-31' });
    expect(resumenPersona(vacio, d, clave)).toMatchObject({ partes: 0, asignadas: 0, primera: '', meses: [], regPartes: 0 });
  });
});

describe('PDF de la ficha', () => {
  const libs: Libs = { jsPDF, autoTable: autoTable as unknown as Libs['autoTable'] };
  const o = { desde: P.desde, hasta: P.hasta, fechaTexto: 'Puerto Montt, 18 de Diciembre 2026', firmas: ['Ayudante', 'Capitán'] };
  it('con todas las secciones', () => {
    const doc = pdfFichaPersona(libs, d, F, clave, o, { resumen: true, horas: true, comparacion: true, partes: true, guardias: true, registros: true });
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
  });
  it('horas hombre: total, llamado y cuartel separados y una fila por mes; sin horas no hay tabla', () => {
    const tablas = (filtrado: typeof F, c: string) => {
      const t: Array<{ head: string[][]; body: string[][] }> = [];
      const spy: Libs = { jsPDF, autoTable: ((doc: unknown, op: (typeof t)[number]) => { t.push(op); return (autoTable as unknown as Libs['autoTable'])(doc as never, op as never); }) as unknown as Libs['autoTable'] };
      pdfFichaPersona(spy, d, filtrado, c, o, { resumen: false, horas: true, comparacion: false, partes: false, guardias: false, registros: false });
      return t;
    };
    const h = horasDePersona(F, d, clave), [t] = tablas(F, clave);
    expect(t.head[0]).toEqual(['Mes', 'Partes', 'Al llamado', 'Cubriendo cuartel', 'Total']);
    expect(t.body).toHaveLength(h.meses.length + 1);
    expect(t.body[0][0]).toBe('Enero 2026');
    expect(t.body[t.body.length - 1]).toEqual(['TOTAL', String(h.partes), txtHoras(h.llamado), txtHoras(h.cuartel), txtHoras(h.total)]);
    expect(tablas(filtrarFicha(d, { desde: '2031-01-01', hasta: '2031-01-31' }), clave)).toHaveLength(0);
  });
  it('solo una sección y sin actividad', () => {
    const vacio = filtrarFicha(d, { desde: '2031-01-01', hasta: '2031-01-31' });
    const doc = pdfFichaPersona(libs, d, vacio, clave, o, { resumen: false, horas: false, comparacion: true, partes: true, guardias: false, registros: false });
    expect(doc.getNumberOfPages()).toBe(1);
  });
});
