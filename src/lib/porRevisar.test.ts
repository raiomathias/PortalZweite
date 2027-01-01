import { describe, expect, it } from 'vitest';
import type { AsignacionCargo, Cargo, Guardia, TurnoDia, TurnoSemanal } from '@/api/types';
import { avisosCargos, diaLibre, domingoDe, nochesSinGuardia, problemaHoras, semanaLibre, semanasSinTurno, turnoDeNoche } from './porRevisar';

const HOY = '2026-11-27'; // viernes
const g = (fecha: string, tipo = 'Nocturna') => ({ fecha, tipo }) as Guardia;
const t = (desde: string, hasta: string) => ({ desde, hasta }) as TurnoSemanal;

describe('partes con horas por corregir', () => {
  const p = (hora_inicio: string | null, hora_termino: string | null, fecha_inicio = '2026-11-20') => problemaHoras({ fecha_inicio, hora_inicio, hora_termino }, HOY);
  it('dice qué falta', () => {
    expect(p('10:00', null)).toBe('Sin hora de término');
    expect(p(null, '10:00')).toBe('Sin hora de inicio');
    expect(p(null, null)).toBe('Sin hora de inicio ni de término');
    expect(p('10:00:00', '10:00:00')).toBe('Inicio y término a la misma hora');
    expect(p('10:00', '23:30')).toBe('Duración de más de 12 horas');
  });
  it('no molesta con los correctos, los que pasan de medianoche ni los de hoy en curso', () => {
    expect(p('10:00', '11:30')).toBeNull();
    expect(p('23:30', '01:00')).toBeNull();
    expect(p('10:00', null, HOY)).toBeNull();
  });
});

describe('noches sin guardia', () => {
  it('cuenta hasta anoche, no la de hoy, y la diurna no la reemplaza', () => {
    const r = nochesSinGuardia([g('2026-11-25'), g('2026-11-26', 'Diurna')], HOY, '15:00');
    expect(r[0]).toBe('2026-11-26');
    expect(r).not.toContain('2026-11-25');
    expect(r).not.toContain(HOY);
    expect(r.at(-1)).toBe('2026-10-28');
  });
  it('de madrugada la noche sigue en curso', () => expect(nochesSinGuardia([], HOY, '03:00')[0]).toBe('2026-11-25'));
});

describe('quién estaba de turno esa noche', () => {
  const sem = [{ desde: '2026-11-22', hasta: '2026-11-28', oficial: '202', responsable: 'Ana Prueba' }] as TurnoSemanal[];
  const dia = [{ fecha: '2026-11-26', tipo: 'Nocturna', a_cargo: 'Eva Especial' }, { fecha: '2026-11-25', tipo: 'Diurna', a_cargo: 'No Cuenta' }, { fecha: '2026-11-24', tipo: 'Nocturna', a_cargo: null }] as TurnoDia[];
  const nombre = (c: string, f: string, h: string) => (c === '202' && f < '2026-11-28' && h === '20:00' ? 'Luis Teniente' : null);
  it('el teniente es el titular de la clave en esa fecha', () => {
    expect(turnoDeNoche('2026-11-25', sem, dia, nombre)).toEqual({ teniente: 'Luis Teniente (202)', encargado: 'Ana Prueba' });
    expect(turnoDeNoche('2026-11-28', sem, dia, nombre).teniente).toBe('clave 202, sin titular en esa fecha');
  });
  it('el oficial a cargo de un turno especial de la noche reemplaza al encargado', () => {
    expect(turnoDeNoche('2026-11-26', sem, dia, nombre).encargado).toBe('Eva Especial');
    expect(turnoDeNoche('2026-11-24', sem, dia, nombre).encargado).toBe('Ana Prueba');
  });
  it('sin turno, sin nombres', () => expect(turnoDeNoche('2026-11-01', sem, dia, nombre)).toEqual({ teniente: null, encargado: null }));
});

describe('semanas sin turno', () => {
  it('revisa la actual y la próxima, de domingo a sábado', () => {
    expect(domingoDe(HOY)).toBe('2026-11-22');
    expect(semanasSinTurno([t('2026-11-22', '2026-11-28')], HOY)).toEqual([{ desde: '2026-11-29', hasta: '2026-12-05', actual: false }]);
    expect(semanasSinTurno([], HOY)).toHaveLength(2);
  });
  it('propone la primera libre desde la que se ve', () => {
    const ts = [t('2026-11-22', '2026-11-28'), t('2026-11-29', '2026-12-05'), t('2026-12-13', '2026-12-19')];
    expect(semanaLibre(ts, HOY)).toBe('2026-12-06');
    expect(semanaLibre(ts, '2026-12-15')).toBe('2026-12-20');
  });
});

it('el turno de un día propone el primer día sin turno', () => {
  expect(diaLibre([{ fecha: '2026-11-27' }, { fecha: '2026-11-28' }] as TurnoDia[], HOY)).toBe('2026-11-29');
  expect(diaLibre([], HOY)).toBe(HOY);
});

describe('cargos', () => {
  const c = (clave: string) => ({ clave, nombre: clave, orden: 1 }) as Cargo;
  const a = (cargo: string, desde: string, hasta: string | null) => ({ id: 1, cargo, usuario: '1', nombre: null, desde, hasta }) as AsignacionCargo;
  const r = (as: AsignacionCargo[]) => avisosCargos([c('42')], as, `${HOY}T15:00`);
  it('avisa si no tiene titular, salvo que ya haya uno preparado', () => {
    expect(r([])[0].tipo).toBe('sin-titular');
    expect(r([a('42', '2025-01-01', '2026-01-01')])[0].tipo).toBe('sin-titular');
    expect(r([a('42', '2026-12-01', null)])).toEqual([]);
  });
  it('avisa si termina pronto y nadie sigue', () => {
    expect(r([a('42', '2025-01-01', '2026-12-10')])[0]).toMatchObject({ tipo: 'termina', hasta: '2026-12-10' });
    expect(r([a('42', '2025-01-01', '2026-12-10'), a('42', '2026-12-11', null)])).toEqual([]);
    expect(r([a('42', '2025-01-01', '2027-06-01')])).toEqual([]);
    expect(r([a('42', '2025-01-01', null)])).toEqual([]);
  });
});
