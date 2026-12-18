import { describe, expect, it } from 'vitest';
import type { Guardia } from '@/api/types';
import { celdasMes, coincide, FILTROS_CAL, moverCursor, nombreCorto, opcionesFiltros, periodo, porFecha, resumir, tituloPeriodo } from './calendarioGuardias';

const int = (clave: string, nombre: string, x: Partial<Guardia['integrantes'][number]> = {}) =>
  ({ clave, nombre, pieza: null, cama: null, observacion: null, de_turno: true, es_jefe: false, es_conductor: false, ...x });
const g = (x: Partial<Guardia>): Guardia => ({
  id: 1, uid: 'G-20261210-N', fecha: '2026-12-10', tipo: 'Nocturna', version: 1, creado_por: 'Ana Pérez', observaciones: null,
  integrantes: [int('225', 'Matías Fuentes', { es_jefe: true }), int('230', 'Diego Soto', { es_conductor: true }), int('240', 'Eva Ruiz', { de_turno: false, observacion: 'Falla' }), int('241', 'Luis Mora', { observacion: 'Atraso 15 min' })],
  emergencias: [{ parte_id: 9, codigo: '2026-100' }], ...x,
});

describe('calendario de guardias', () => {
  it('resume jefe, conductor, presentes, inasistencias y emergencias', () => {
    const r = resumir(g({}));
    expect(r).toMatchObject({ jefe: 'Matías Fuentes', conductor: 'Diego Soto', total: 4, presentes: 3, injustificadas: 1, atrasos: 1, emergencias: 1, alerta: '1 inasistencia' });
  });
  it('filtra por jefe, reportante, fechas y tipo', () => {
    const x = g({});
    expect(coincide(x, FILTROS_CAL)).toBe(true);
    expect(coincide(x, { ...FILTROS_CAL, jefe: '225' })).toBe(true);
    expect(coincide(x, { ...FILTROS_CAL, jefe: '230' })).toBe(false);
    expect(coincide(x, { ...FILTROS_CAL, rep: 'Ana Pérez' })).toBe(true);
    expect(coincide(x, { ...FILTROS_CAL, rep: 'Otro' })).toBe(false);
    expect(coincide(x, { ...FILTROS_CAL, desde: '2026-12-10', hasta: '2026-12-10' })).toBe(true);
    expect(coincide(x, { ...FILTROS_CAL, desde: '2026-12-11' })).toBe(false);
    expect(coincide(x, { ...FILTROS_CAL, tipo: 'Diurna' })).toBe(false);
  });
  it('arma el mes en semanas completas de lunes a domingo', () => {
    const c = celdasMes('2026-12-18');
    expect(c[0]).toEqual({ fecha: '2026-11-30', dentro: false });
    expect(c.at(-1)).toEqual({ fecha: '2027-01-03', dentro: false });
    expect(c.length % 7).toBe(0);
  });
  it('calcula períodos, navegación y títulos', () => {
    expect(periodo('semana', '2026-12-18', FILTROS_CAL, '2026-12-18')).toEqual({ desde: '2026-12-14', hasta: '2026-12-20' });
    expect(periodo('mes', '2026-02-10', FILTROS_CAL, '2026-12-18')).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' });
    expect(periodo('lista', '2026-12-18', { ...FILTROS_CAL, desde: '2026-10-01', hasta: '2026-10-15' }, '2026-12-18')).toEqual({ desde: '2026-10-01', hasta: '2026-10-15' });
    expect(moverCursor('mes', '2026-01-31', -1)).toBe('2025-12-01');
    expect(moverCursor('mes', '2026-01-31', 1)).toBe('2026-02-01');
    expect(tituloPeriodo('mes', { desde: '2026-12-01', hasta: '2026-12-31' }, false)).toBe('Diciembre 2026');
    expect(tituloPeriodo('semana', { desde: '2026-12-14', hasta: '2026-12-20' }, false)).toBe('14 dic – 20 dic 2026');
  });
  it('indexa por fecha y arma opciones de filtros', () => {
    const lista = [g({}), g({ id: 2, tipo: 'Diurna', creado_por: 'Bruno Díaz' })];
    expect(Object.keys(porFecha(lista).get('2026-12-10')!).sort()).toEqual(['Diurna', 'Nocturna']);
    expect(opcionesFiltros(lista)).toEqual({ jefes: [{ clave: '225', nombre: 'Matías Fuentes' }], reportantes: ['Ana Pérez', 'Bruno Díaz'] });
    expect(nombreCorto('Matías Fuentes Soto')).toBe('M. Fuentes Soto');
  });
});
