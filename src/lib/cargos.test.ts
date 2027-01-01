import { describe, expect, it } from 'vitest';
import { claveDePersona, estadoTramo, titularEn, tramosDe } from './cargos';

const T = tramosDe([['42', '211', '2025-01-01', '2026-05-31'], ['42', '225', '2026-06-01', null], ['204', '226', '2026-01-01', null]]);

describe('claves radiales de cargos', () => {
  it('la clave del cargo es de quien lo tenía en la fecha', () => {
    expect(titularEn(T, '42', '2025-08-10')).toBe('211');
    expect(titularEn(T, '42', '2026-05-31')).toBe('211');
    expect(titularEn(T, '42', '2026-06-01')).toBe('225');
    expect(titularEn(T, '42', '2030-01-01')).toBe('225');
    expect(titularEn(T, '42', '2024-12-31')).toBeNull();
    expect(titularEn(T, '204', '2025-12-31')).toBeNull();
  });
  it('una clave que no es de cargo (o sin titular) queda igual', () => {
    expect(claveDePersona(T, '214', '2026-06-01')).toBe('214');
    expect(claveDePersona(T, '42', '2024-01-01')).toBe('42');
    expect(claveDePersona(T, '204', '2026-03-01')).toBe('226');
  });
});

describe('cambio de titular a mitad del día', () => {
  // Como el del 31-12-2026 a las 15:00.
  const H = tramosDe([['42', '266', '2025-01-01', '2026-12-31', '00:00', '15:00'], ['42', '264', '2026-12-31', '2028-12-30', '15:00', null]]);
  it('manda la hora del parte', () => {
    expect(titularEn(H, '42', '2026-12-31', '14:59')).toBe('266');
    expect(titularEn(H, '42', '2026-12-31', '15:00')).toBe('264');
    expect(claveDePersona(H, '42', '2026-12-31', '13:00:00')).toBe('266');
  });
  it('sin hora, ese día es de quien asumió al último', () => {
    expect(titularEn(H, '42', '2026-12-31')).toBe('264');
    expect(titularEn(H, '42', '2026-12-30')).toBe('266');
  });
  it('el último día sin hora de término va completo', () => {
    expect(titularEn(H, '42', '2028-12-30', '23:59')).toBe('264');
    expect(titularEn(H, '42', '2028-12-31', '00:00')).toBeNull();
  });
  it('estado de cada período', () => {
    expect(H.map((t) => estadoTramo(t, '2026-12-31T14:00'))).toEqual(['vigente', 'proximo']);
    expect(H.map((t) => estadoTramo(t, '2026-12-31T15:00'))).toEqual(['anterior', 'vigente']);
  });
});
