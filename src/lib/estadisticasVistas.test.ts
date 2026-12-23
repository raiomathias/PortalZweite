import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import type { StatsDatos } from '@/api/types';
import { atajosPeriodo, concentracion, datosResumen, filtrosIniciales, hastaHoy, horasDePersona, leerBloques, leerPuesto, motivoSinHoras, rangoVisible, txtPct } from './estadisticasVistas';
import { aplicarRapido, FILTROS_INICIALES, filtrar, prep, sGuardias, sResumen, type ParteStats } from './estadisticas';
import { horasPorMes, horasPorParte, horasPorPersona, resumenHoras } from './horasHombre';

const require = createRequire(import.meta.url);
const d = prep(require('../../docs/ui-mock/rpc.js').handle('pd_admin_stats_datos', {}) as StatsDatos);
const F = filtrar(d, FILTROS_INICIALES), hoy = '2026-11-27';

describe('datosResumen', () => {
  it('coincide con los indicadores y el mapa de calor del resumen original', () => {
    const r = datosResumen(F), b = sResumen(F, { datos: d, f: FILTROS_INICIALES, hoy });
    const kpi = b[0].tipo === 'kpis' ? b[0].items : [];
    expect([r.partes, r.asistencias, r.salidas, r.personas, r.guardias]).toEqual(kpi.slice(0, 5).map((k) => k.num));
    expect(r.duracion).toBe(kpi[5].texto);
    expect(r.actos[0][0]).toBe(kpi[7].texto);
    expect(JSON.stringify(b)).toContain(JSON.stringify(r.calor));
  });
  it('no falla sin datos', () => expect(datosResumen({ partes: [], guardias: [] }).partes).toBe(0));
});

describe('horasDePersona', () => {
  const primera = horasPorPersona(F.partes, d)[0];
  it('sus meses suman su total y cubren todos los meses del período', () => {
    const h = horasDePersona(F, d, primera.c);
    expect(h.total).toBe(primera.total);
    expect(h.meses.reduce((s, m) => s + m.total, 0)).toBe(h.total);
    expect(h.meses.map((m) => m.mes)).toEqual(horasPorMes(F.partes).map((m) => m.mes));
    expect(h.puesto).toBe(1);
  });
  it('quien no asistió queda en cero y sin puesto', () => expect(horasDePersona(F, d, 'nadie')).toMatchObject({ total: 0, puesto: null, mejor: null }));
});

describe('horas por parte', () => {
  it('mediana y peso de los mayores', () => {
    const H = [100, 40, 20, 20].map((total) => ({ total })) as ReturnType<typeof horasPorParte>;
    expect(concentracion(H)).toEqual({ mediana: 30, top: 4, pctTop: 100 });
    expect(concentracion([]).mediana).toBe(0);
  });
  it('todo parte que no suma tiene un motivo', () => {
    const p = (hi: string | null, ht: string | null) => motivoSinHoras({ hi, ht } as ParteStats);
    expect([p(null, null), p(null, '10:00'), p('10:00', null), p('10:00', '10:00'), p('01:00', '20:00')])
      .toEqual(['Sin hora de inicio ni de término', 'Sin hora de inicio', 'Sin hora de término', 'Inicio y término a la misma hora', 'Duración de más de 12 horas']);
    expect(resumenHoras(F.partes).conHoras).toBe(horasPorParte(F.partes).length);
  });
});

describe('rangoVisible', () => {
  it('usa las fechas con datos y no pasa de hoy', () => {
    const r = rangoVisible(F, { ...FILTROS_INICIALES, desde: '2026-01-01', hasta: '2026-12-31' }, hoy);
    expect(r).toEqual({ desde: '2026-01-01', hasta: hoy });
    expect(rangoVisible({ partes: [], guardias: [] }, FILTROS_INICIALES, hoy)).toBeNull();
  });
});

describe('período inicial', () => {
  it('es el año en curso', () => {
    expect(filtrosIniciales(hoy)).toEqual({ ...FILTROS_INICIALES, rapido: 'y2026', desde: '2026-01-01', hasta: '2026-12-31' });
    expect(filtrosIniciales('2027-01-01')).toMatchObject({ rapido: 'y2027', desde: '2027-01-01' });
  });
  it('el 1 de enero el año nuevo ya se puede elegir aunque no tenga datos', () => {
    const k = atajosPeriodo(d, '2027-01-01').map((x) => x[0]);
    expect(k).toEqual(['todo', 'y2025', 'y2026', 'y2027', 'mes', '30', '90', '365']);
    expect(atajosPeriodo(d, hoy).filter(([x]) => x === 'y2026')).toHaveLength(1);
    expect(aplicarRapido(FILTROS_INICIALES, '365', '2026-12-18')).toMatchObject({ desde: '2025-12-19', hasta: '' });
  });
  it('no cuenta como faltantes las noches que todavía no llegan', () => {
    const f = filtrosIniciales(hoy), noches = (g: typeof f) => leerBloques(sGuardias(filtrar(d, f), { datos: d, f: g, hoy })).kpi('Noches con guardia registrada').texto;
    expect(noches(f)).toMatch(/ de 365$/);
    expect(noches(hastaHoy(d, f, hoy))).toMatch(/ de 331$/);
    expect(hastaHoy(d, FILTROS_INICIALES, hoy)).toBe(FILTROS_INICIALES);
    expect(hastaHoy(d, filtrosIniciales('2027-01-01'), '2027-01-01').hasta).toBe('2027-01-01');
  });
});

describe('leerBloques', () => {
  it('encuentra datos y tarjetas por su título y avisa si no existen', () => {
    const b = leerBloques(sResumen(F, { datos: d, f: FILTROS_INICIALES, hoy }));
    expect(b.kpi('Partes de emergencia').num).toBe(F.partes.length);
    expect(b.kpi('Tipo de acto más frecuente').detalle).toMatch(/\d %/);
    expect(b.de('Actos más frecuentes', 'barras')).toHaveLength(1);
    expect(leerPuesto({ label: 'Ana Pérez (7)', v: 12, txt: '12 · 5,2%', tip: 'Ana Pérez · Activos · Partes: 12' })).toEqual({ nombre: 'Ana Pérez', clave: '7', v: 12, valor: '12', extra: '5,2 %', detalle: 'Activos · Partes: 12' });
    expect(leerPuesto({ label: 'Luis (8)', v: 3 })).toMatchObject({ clave: '8', valor: '3', extra: '' });
    expect(() => b.de('Otra cosa', 'barras')).toThrow(/Otra cosa/);
  });
});

it('txtPct no redondea a 100 % cuando queda un resto', () => {
  expect([txtPct(6458, 6475), txtPct(5, 5), txtPct(17, 6475), txtPct(1, 4), txtPct(9968, 10000), txtPct(99999, 100000)]).toEqual(['99,7 %', '100 %', '0,3 %', '25 %', '99,7 %', '99,9 %']);
});
