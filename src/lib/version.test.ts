import { expect, it } from 'vitest';
import { puedeRecargar } from './version';

it('solo recarga sola cuando no se pierde nada', () => {
  const libre = { ruta: '/', tocado: false, abierto: false, guardando: false };
  expect(puedeRecargar(libre)).toBe(true);
  expect(puedeRecargar({ ...libre, tocado: true })).toBe(false);
  expect(puedeRecargar({ ...libre, abierto: true })).toBe(false);
  expect(puedeRecargar({ ...libre, guardando: true })).toBe(false);
  expect(puedeRecargar({ ...libre, ruta: '/emergencia/listo' })).toBe(false);
});
