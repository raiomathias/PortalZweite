import { describe, expect, it } from 'vitest';
import { configVacia, sincronizarDias, tramosDe, validarConfig, type ConfigPreseleccion } from './preseleccion';

const base = (c: Partial<ConfigPreseleccion>): ConfigPreseleccion => ({ ...configVacia('2026-12-01'), ...c });

describe('preselección: tramos', () => {
  it('días completos: un solo tramo de 00:00 del primer día a 23:59 del último', () => {
    expect(tramosDe(base({ modo: 'dias', desde: '2026-12-01', hasta: '2026-12-03' }))).toEqual([{ inicio: '2026-12-01T00:00', fin: '2026-12-03T23:59' }]);
    expect(tramosDe(base({ modo: 'dias', desde: '2026-12-05', hasta: '2026-12-05' }))).toEqual([{ inicio: '2026-12-05T00:00', fin: '2026-12-05T23:59' }]);
  });
  it('bloque continuo: de la fecha y hora de inicio a las de término', () => {
    expect(tramosDe(base({ modo: 'bloque', desde: '2026-12-07', hi: '19:00', hasta: '2026-12-09', ht: '22:00' }))).toEqual([{ inicio: '2026-12-07T19:00', fin: '2026-12-09T22:00' }]);
  });
  it('horario por día: un tramo por día activo, cada uno con su horario; cruza medianoche si el término es menor', () => {
    const c = base({ modo: 'franja', desde: '2026-12-07', hasta: '2026-12-09', hi: '08:00', ht: '12:00' });
    c.dias = sincronizarDias(c);
    c.dias[1] = { ...c.dias[1], hi: '10:00', ht: '11:00' };
    c.dias[2] = { ...c.dias[2], hi: '22:00', ht: '02:00' };
    expect(tramosDe(c)).toEqual([
      { inicio: '2026-12-07T08:00', fin: '2026-12-07T12:00' },
      { inicio: '2026-12-08T10:00', fin: '2026-12-08T11:00' },
      { inicio: '2026-12-09T22:00', fin: '2026-12-10T02:00' },
    ]);
    c.dias[0] = { ...c.dias[0], activo: false };
    expect(tramosDe(c)).toHaveLength(2);
  });
  it('al cambiar el rango se conservan los días ya editados', () => {
    const c = base({ modo: 'franja', desde: '2026-12-07', hasta: '2026-12-08', hi: '08:00', ht: '12:00' });
    c.dias = sincronizarDias(c);
    c.dias[1] = { ...c.dias[1], hi: '10:00' };
    const d = sincronizarDias({ ...c, hasta: '2026-12-09' });
    expect(d.map((x) => [x.fecha, x.hi])).toEqual([['2026-12-07', '08:00'], ['2026-12-08', '10:00'], ['2026-12-09', '08:00']]);
  });
});

describe('preselección: validación', () => {
  it('pide fechas en orden y horas válidas', () => {
    expect(validarConfig(base({ modo: 'dias', desde: '2026-12-03', hasta: '2026-12-01' }))).toMatch(/anterior/);
    expect(validarConfig(base({ modo: 'bloque', desde: '2026-12-01', hasta: '2026-12-01', hi: '10:00', ht: '09:00' }))).toMatch(/después/);
    expect(validarConfig(base({ modo: 'bloque', desde: '2026-12-01', hasta: '2026-12-01', hi: '10', ht: '' }))).toMatch(/HH:MM/);
    expect(validarConfig(base({ modo: 'dias', desde: '2026-12-01', hasta: '2026-12-02' }))).toBeNull();
  });
  it('horario por día: al menos un día activo y cada horario válido', () => {
    const c = base({ modo: 'franja', desde: '2026-12-07', hasta: '2026-12-08', hi: '08:00', ht: '12:00' });
    c.dias = sincronizarDias(c);
    expect(validarConfig(c)).toBeNull();
    expect(validarConfig({ ...c, dias: c.dias.map((d) => ({ ...d, activo: false })) })).toMatch(/al menos un día/);
    expect(validarConfig({ ...c, dias: c.dias.map((d, i) => (i === 1 ? { ...d, ht: '' } : d)) })).toMatch(/08-12-2026/);
  });
  it('limita el rango a 120 días', () => {
    expect(validarConfig(base({ modo: 'dias', desde: '2026-01-01', hasta: '2026-12-31' }))).toMatch(/120/);
  });
});
