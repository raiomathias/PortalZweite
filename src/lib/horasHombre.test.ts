import { describe, expect, it } from 'vitest';
import type { StatsDatos } from '@/api/types';
import { prep } from './estadisticas';
import { enHoras, horasEnTiempo, horasPorMes, horasPorParte, horasPorPersona, resumenHoras, txtHoras } from './horasHombre';

type P = StatsDatos['partes'][number];
const parte = (id: number, f: string, hi: string | null, ht: string | null, a: P['a']) => ({ id, c: `2026-${id}`, f, hi, ht, t: '10-0', d: 'Calle', m: [], p: false, x: false, r: null, u: [], a }) as unknown as P;
const d = prep({
  partes: [
    parte(1, '2026-01-10', '10:00', '11:30', [['1', 'activos', false], ['2', 'activos', true]]),
    parte(2, '2026-03-31', '23:18', '01:03', [['1', 'activos', false]]), // cruza medianoche: 105 min
    parte(3, '2026-03-05', '10:00', null, [['1', 'activos', false]]), // sin término
    parte(4, '2026-03-06', '13:12', '12:57', [['2', 'activos', false]]), // horas invertidas: 23 h 45 min no es válido
  ],
  guardias: [], cargos: [], personas: [['1', 'Uno', 'activos', true, 'Voluntario', false], ['2', 'Dos', 'activos', true, 'Voluntario', false]],
} as unknown as StatsDatos);

describe('horas hombre', () => {
  it('multiplica la duración por los asistentes y separa llamado de cuartel', () => {
    const r = resumenHoras(d.partes);
    expect([r.total, r.llamado, r.cuartel, r.conHoras, r.personas]).toEqual([285, 195, 90, 2, 2]);
    expect(r.sinHoras.map((p) => p.id)).toEqual([3, 4]);
  });
  it('ordena partes y personas de más a menos horas, y las personas suman el total', () => {
    expect(horasPorParte(d.partes).map((p) => [p.id, p.total])).toEqual([[1, 180], [2, 105]]);
    const pp = horasPorPersona(d.partes, d);
    expect(pp.map((p) => [p.c, p.total, p.cuartel, p.partes])).toEqual([['1', 195, 0, 2], ['2', 90, 90, 1]]);
    expect(pp.reduce((s, p) => s + p.total, 0)).toBe(resumenHoras(d.partes).total);
  });
  it('agrupa por mes sin saltarse los vacíos, en total y por persona', () => {
    expect(horasPorMes(d.partes).map((m) => [m.mes, m.total])).toEqual([['2026-01', 180], ['2026-02', 0], ['2026-03', 105]]);
    expect(horasPorMes(d.partes, '2').map((m) => [m.mes, m.total])).toEqual([['2026-01', 90]]);
    const { v } = horasEnTiempo({ partes: d.partes, guardias: [] }, 'mes');
    expect(v.reduce((s, h) => s + h.total, 0)).toBe(285);
  });
  it('da formato a las horas', () => {
    expect([txtHoras(450), txtHoras(74040), enHoras(105)]).toEqual(['7,5 h', '1.234 h', 1.8]);
  });
});
