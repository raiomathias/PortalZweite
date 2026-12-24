import { describe, expect, it } from 'vitest';
import { mesCompleto, mismoDia, semanas, sumarMeses, tituloMes, tocarRango, unAnioAntes } from './calendario';

describe('calendario', () => {
  it('semanas de lunes a domingo', () => {
    const s = semanas('2026-11'); expect(s[0][0]).toBe('2026-10-26'); expect(s[0][6]).toBe('2026-11-01'); expect(s.at(-1)![6]).toBe('2026-12-06');
    expect(semanas('2027-02')).toHaveLength(4); // empieza en lunes y tiene 28 días
  });
  it('meses que cruzan el año', () => {
    expect(sumarMeses('2026-12', 1)).toBe('2027-01'); expect(sumarMeses('2026-01', -1)).toBe('2025-12'); expect(sumarMeses('2026-03', -15)).toBe('2024-12');
    expect(mismoDia('2026-01-31', '2026-02')).toBe('2026-02-28'); expect(tituloMes('2026-09')).toBe('Septiembre 2026');
  });
  it('un año antes respeta el fin de mes', () => {
    expect(unAnioAntes('2026-10-15')).toBe('2025-10-15'); expect(unAnioAntes('2024-02-29')).toBe('2023-02-28'); expect(unAnioAntes('2025-02-28')).toBe('2024-02-29');
  });
  it('rango en dos toques', () => {
    const v = { desde: '', hasta: '' }, a = tocarRango(v, '2026-10-10');
    expect(a).toEqual({ desde: '2026-10-10', hasta: '' }); expect(tocarRango(a, '2026-10-05')).toEqual({ desde: '2026-10-05', hasta: '2026-10-10' });
    expect(tocarRango(a, '2026-10-10')).toEqual({ desde: '2026-10-10', hasta: '2026-10-10' });
    expect(tocarRango({ desde: '2026-10-05', hasta: '2026-10-10' }, '2026-11-01')).toEqual({ desde: '2026-11-01', hasta: '' });
  });
  it('mes completo', () => { expect(mesCompleto('2026-02-01', '2026-02-28')).toBe('2026-02'); expect(mesCompleto('2026-02-01', '2026-02-27')).toBeNull(); expect(mesCompleto('', '')).toBeNull(); });
});
