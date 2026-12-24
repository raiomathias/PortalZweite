import { expect, it } from 'vitest';
import { esOtraVersion } from './version';

it('avisa solo si lo publicado es otra compilación', () => {
  expect(esOtraVersion({ id: 'b' }, 'a')).toBe(true);
  expect(esOtraVersion({ id: 'a' }, 'a')).toBe(false);
  for (const raro of [null, undefined, {}, { id: '' }, { id: 3 }, 'hola']) expect(esOtraVersion(raro, 'a')).toBe(false);
});
