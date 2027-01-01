import { describe, expect, it } from 'vitest';
import { camasRepetidas, personaDeNombre, personasDelTurno } from './sugerenciaGuardia';

const dir = [['1', 'Pérez A. Agustín S.'], ['2', 'Soto N. Martín A.'], ['3', 'Soto B. Martín E.'], ['4', 'Von Berg M. Vicente I.'], ['5', 'Rojas De A. Mathías J.']].map(([clave, nombre]) => ({ clave, nombre }));
describe('nombres de la Orden del Día → directorio', () => {
  it('sin importar orden ni acentos', () => {
    expect(personaDeNombre('Agustin Perez', dir)?.clave).toBe('1');
    expect(personaDeNombre('Vicente von Berg', dir)?.clave).toBe('4');
    expect(personaDeNombre('Mathias Rojas', dir)?.clave).toBe('5');
  });
  it('la inicial decide entre dos iguales; sin ella queda sin calzar', () => {
    expect(personaDeNombre('Martín Soto B.', dir)?.clave).toBe('3');
    expect(personaDeNombre('Martín Soto', dir)).toBeNull();
  });
  it('separa lo que no es una persona y no repite', () => {
    const r = personasDelTurno(['Agustín Pérez', 'GUARDIA NAVIDAD', 'Agustín Pérez', 'Agustín'], dir);
    expect(r.personas.map((p) => p.clave)).toEqual(['1']);
    expect(r.sinCalzar).toEqual(['GUARDIA NAVIDAD', 'Agustín']);
  });
});
it('camas repetidas: no cuentan inasistencias, camas vacías ni la misma persona dos veces', () => {
  const g = (clave: string, pieza: string, cama: string, inasistencia = false) => ({ clave, nombre: 'P' + clave, pieza, cama, inasistencia });
  expect(camasRepetidas([g('1', '1', '2'), g('1', '1', '2'), g('2', '', ''), g('3', '', ''), g('4', '1', '2', true), g('5', '1', '')]).size).toBe(0);
  const r = camasRepetidas([g('1', '1', '2'), g('2', '1', '2'), g('3', '2', '2')]);
  expect([...r]).toEqual([['1', ['P2']], ['2', ['P1']]]);
});
