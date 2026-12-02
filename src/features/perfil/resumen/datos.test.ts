import { describe, expect, it } from 'vitest';
import type { ResumenAnual } from '@/api/types';
import { fechaLarga, hm, iniciales, insignias, laminasDe, mesMax, primerNombre, tiposTop } from './datos';

const base: ResumenAnual = {
  anio: 2026, clave: '217', nombre: 'Vargas A. Agustín S.', emergencias: 222, totalCia: 408, minutos: 11508, conDuracion: 208,
  larga: { min: 570, fecha: '2026-10-18', tipo: '10-3-9' },
  tipos: [{ acto: '10-6', n: 66 }, { acto: '10-0', n: 51 }, { acto: '10-10', n: 24 }, { acto: '10-5', n: 19 }, { acto: '10-4', n: 14 }, { acto: '6-16', n: 7 }],
  meses: [23, 15, 42, 24, 2, 24, 23, 16, 19, 16, 18, 0], guardias: 77, noches: 61, jefe: 0, conductor: 0,
  companero: { clave: '296', nombre: 'Von Freeden M. Vicente I.', juntos: 128 },
};

describe('resumen anual', () => {
  it('nombres con el formato de la base', () => {
    expect(primerNombre('Vargas A. Agustín S.')).toBe('Agustín');
    expect(primerNombre('Michell De A. Mathias J.')).toBe('Mathias');
    expect(primerNombre('Felipe Andrade Gallardo')).toBe('Felipe');
    expect(iniciales('Vargas A. Agustín S.')).toBe('AV');
    expect(iniciales('Felipe Andrade Gallardo')).toBe('FA');
  });
  it('textos de tiempo y fecha', () => {
    expect(hm(570)).toBe('9 h 30 min');
    expect(hm(45)).toBe('45 min');
    expect(hm(180)).toBe('3 h');
    expect(fechaLarga('2026-10-18')).toBe('18 de octubre');
  });
  it('tipos: los 4 primeros y el resto en «Otros»', () => {
    expect(tiposTop(base)).toEqual([{ acto: '10-6', n: 66 }, { acto: '10-0', n: 51 }, { acto: '10-10', n: 24 }, { acto: '10-5', n: 19 }, { acto: 'Otros', n: 21 }]);
    expect(tiposTop({ ...base, tipos: base.tipos.slice(0, 5) })).toHaveLength(5);
  });
  it('mes más intenso', () => { expect(mesMax(base)).toEqual({ i: 2, n: 42 }); });
  it('insignias según umbrales', () => {
    expect(insignias(base).map((i) => [i.id, i.ok])).toEqual([['noche', true], ['listo', true], ['maraton', true], ['mando', false]]);
  });
  it('solo las láminas con datos', () => {
    // Sin dupla de la compañía: solo «más llamados compartidos».
    expect(laminasDe(base)).toEqual(['portada', 'emergencias', 'horas', 'tipos', 'guardias', 'mes', 'compartidos', 'insignias', 'resumen']);
    // Dupla distinta de quien más salió: las dos láminas.
    const otra = { ...base, dupla: { clave: '273', nombre: 'Guarda D. Cristóbal A.', juntos: 109 } };
    expect(laminasDe(otra).filter((l) => l === 'compartidos' || l === 'dupla')).toEqual(['compartidos', 'dupla']);
    // La misma persona: una sola lámina.
    const misma = { ...base, dupla: { ...base.companero! } };
    expect(laminasDe(misma).filter((l) => l === 'compartidos' || l === 'dupla')).toEqual(['dupla']);
    const vacio = { ...base, dupla: null, companeros: [], emergencias: 0, minutos: 0, tipos: [], guardias: 0, noches: 0, companero: null, larga: null, meses: Array(12).fill(0) };
    expect(laminasDe(vacio)).toEqual(['portada', 'insignias', 'resumen']);
    expect(insignias(vacio).every((i) => !i.ok)).toBe(true);
  });
});

describe('cuándo y qué año se muestra', async () => {
  const { anioResumen, resumenEnInicio } = await import('./TarjetaAnual');
  it('en Inicio solo diciembre y enero', () => {
    expect(['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-15', '2027-02-01'].map(resumenEnInicio)).toEqual([false, true, true, true, false]);
  });
  it('en enero se resume el año que terminó', () => {
    expect(anioResumen('2026-12-02')).toBe(2026);
    expect(anioResumen('2027-01-20')).toBe(2026);
    expect(anioResumen('2027-02-01')).toBe(2027);
  });
});
