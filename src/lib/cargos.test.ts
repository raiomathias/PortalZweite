import { describe, expect, it } from 'vitest';
import { claveDePersona, titularEn, tramosDe } from './cargos';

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
