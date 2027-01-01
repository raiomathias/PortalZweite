import { describe, expect, it } from 'vitest';
import { datosBitacora, estadoNoOperativo, revisarBitacora, type CamposBitacora } from './bitacora';

const base: CamposBitacora = { sucesos: [], fecha: '2026-11-27', nivel: '', dano: '', sigueOperativo: null, mantencion: '', proxima: '', ubicacion: 'B-2 G1', observaciones: '' };
const op = { pideNivel: false, preguntaOperativo: true, hoy: '2026-11-27' };

describe('bitácora', () => {
  it('pide decir qué pasó, salvo que haya una observación', () => {
    expect(revisarBitacora(base, op)).toHaveProperty('sucesos');
    expect(revisarBitacora({ ...base, observaciones: 'Falta la etiqueta' }, op)).toEqual({});
    expect(revisarBitacora({ ...base, sucesos: ['uso'] }, op)).toEqual({});
  });
  it('el nivel es obligatorio si el material requiere carga o si se eligió «Carga»', () => {
    expect(revisarBitacora({ ...base, sucesos: ['uso'] }, { ...op, pideNivel: true })).toHaveProperty('nivel');
    expect(revisarBitacora({ ...base, sucesos: ['carga'] }, op)).toHaveProperty('nivel');
    for (const nivel of ['101', '-1', '5.5', 'x']) expect(revisarBitacora({ ...base, sucesos: ['carga'], nivel }, op)).toHaveProperty('nivel');
    for (const nivel of ['0', '100', ' 80 ']) expect(revisarBitacora({ ...base, sucesos: ['carga'], nivel }, op)).toEqual({});
  });
  it('con un daño pide describirlo y decir si sigue operativo', () => {
    expect(Object.keys(revisarBitacora({ ...base, sucesos: ['dano'] }, op)).sort()).toEqual(['dano', 'operativo']);
    expect(revisarBitacora({ ...base, sucesos: ['dano'], dano: 'Mango roto', sigueOperativo: false }, op)).toEqual({});
    expect(revisarBitacora({ ...base, sucesos: ['dano'], dano: 'Mango roto' }, { ...op, preguntaOperativo: false })).toEqual({});
  });
  it('no acepta fechas futuras ni una próxima mantención anterior al registro', () => {
    expect(revisarBitacora({ ...base, sucesos: ['uso'], fecha: '2026-11-28' }, op)).toHaveProperty('fecha');
    expect(revisarBitacora({ ...base, sucesos: ['mantencion'], mantencion: 'Filtro', proxima: '2026-11-01' }, op)).toHaveProperty('proxima');
  });
  it('envía solo lo elegido, aunque se haya escrito en un campo que después se quitó', () => {
    const d = datosBitacora({ ...base, sucesos: ['uso', 'mantencion'], dano: 'escrito y quitado', nivel: '50', mantencion: ' Cambio de filtro ', proxima: '2027-05-01' }, false);
    expect(d).toEqual({ fechaRegistro: '2026-11-27', ubicacionActual: 'B-2 G1', nivelCarga: '', historialCalibracion: 'Cambio de filtro', ultimaIntervencion: '2026-11-27', proximaIntervencion: '2027-05-01', historialDanos: '', ultimoUso: '2026-11-27', ultimoLavado: '', observacionesAdicionales: '' });
    expect(datosBitacora({ ...base, nivel: '70' }, true).nivelCarga).toBe('70');
  });
  it('usa el estado del catálogo', () => {
    expect(estadoNoOperativo(['Operativo', 'En mantención', 'No operativo'])).toBe('No operativo');
    expect(estadoNoOperativo(['Operativo', 'Fuera de servicio'])).toBe('Fuera de servicio');
  });
});
