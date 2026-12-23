import { describe, expect, it } from 'vitest';
import { puestos } from './datos';

describe('puestos', () => {
  it('ordena de mayor a menor, comparte puesto en los empates y omite filas sin dato', () => {
    const f = [{ n: 'a', v: 5 }, { n: 'b', v: 9 }, { n: 'c', v: 5 }, { n: 'd', v: 1 }, { n: 'e', v: null }];
    const m = puestos(f, (x) => x.v);
    expect(f.map((x) => m.get(x))).toEqual([2, 1, 2, 4, undefined]);
  });
});
