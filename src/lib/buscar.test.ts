import { describe, expect, it } from 'vitest';
import { coincide, plano } from './buscar';

describe('buscar sin acentos', () => {
  it('encuentra con o sin tilde, en ambos sentidos, y con ñ o n', () => {
    expect(coincide(plano('agustin'), 'Horn C. Agustín')).toBe(true);
    expect(coincide(plano('Agustín'), 'HORN AGUSTIN')).toBe(true);
    expect(coincide(plano('munoz'), 'Óscar Vidal Muñoz')).toBe(true);
    expect(coincide(plano('PINGÜI'), 'pingui')).toBe(true);
    expect(coincide(plano('agustin'), 'Agusti\u0301n')).toBe(true); // tilde guardada como carácter aparte
  });
  it('vacío coincide con todo; lo demás sigue filtrando; tolera nulos y espacios de más', () => {
    expect(coincide(plano('  '), null)).toBe(true);
    expect(coincide(plano('pedro'), 'Agustín', null, undefined)).toBe(false);
    expect(coincide(plano(' vidal  muñoz '), 'Vidal Muñoz')).toBe(true);
    expect(coincide(plano('262'), 262)).toBe(true);
  });
});
