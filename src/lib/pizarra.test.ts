import { describe, expect, it } from 'vitest';
import type { CamaPizarra } from '@/api/types';
import { camasDePieza, nombreApellido, piezaDeCama, prellenarGuardia, textoEstado, textoLlamados } from './pizarra';

const cama = (x: Partial<CamaPizarra>): CamaPizarra => ({ cama: 1, clave: '1', nombre: 'Rivas A. Andrés S.', estado: 'turno', reemplaza: null, reemplaza_nombre: null, carros: [], llamados: [], anotado_en: '', noche: '2027-01-03', ...x });

describe('pizarra', () => {
  it('numera las camas de 1 a 11 por pieza', () => {
    expect([1, 4, 5, 8, 9, 11].map(piezaDeCama)).toEqual(['1', '1', '2', '2', '3', '3']);
    expect(camasDePieza('3')).toEqual(['9', '10', '11']);
    expect(camasDePieza('')).toHaveLength(11);
  });
  it('muestra nombre y apellido', () => {
    expect(nombreApellido('Vargas A. Agustín S.')).toBe('Agustín Vargas');
    expect(nombreApellido('von Freeden K. Vicente')).toBe('Vicente von Freeden');
    expect(nombreApellido('Camila Rosas Bórquez')).toBe('Camila Rosas');
    expect(nombreApellido('Ercoreca B. Martín', '5', [{ clave: '5', nombre: 'Martín Ercoreca B.' }])).toBe('Martín Ercoreca');
  });
  it('resume los llamados', () => {
    expect(textoLlamados(['Gas', 'Incendio'])).toBe('Incendio, Gas');
    expect(textoLlamados(['Otros', 'Gas', 'Mat-Pel', 'Rescate', 'Incendio', 'Agua'])).toBe('Todos los llamados, Agua');
    expect(textoLlamados([])).toBe('');
  });
  it('prellena el libro: responsable de jefe, reemplazo de turno y apoyo fuera de turno', () => {
    const r = prellenarGuardia({ responsable_clave: '1', personas: [
      cama({}), cama({ cama: 6, clave: '2', nombre: 'Cruz B. Valentina M.', estado: 'apoyo' }),
      cama({ cama: 10, clave: '3', nombre: 'Parra D. Diego', estado: 'reemplazo', reemplaza: '9', reemplaza_nombre: 'Leiva C. Tomás' })] }, new Map());
    expect(r.jefe).toMatchObject({ pieza: '1', cama: '1', deTurno: true });
    expect(r.integrantes.map((i) => [i.persona.clave, i.pieza, i.cama, i.deTurno, i.nota])).toEqual([['2', '2', '6', false, ''], ['3', '3', '10', true, 'Reemplaza a Tomás Leiva']]);
    expect(textoEstado(cama({ estado: 'apoyo' }))).toBe('Apoyo');
  });
});
