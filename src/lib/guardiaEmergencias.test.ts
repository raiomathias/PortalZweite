import { describe, expect, it } from 'vitest';
import { seleccionarEmergenciasGuardia, type EmergenciaGuardia } from './guardiaEmergencias';

const emergencia = (fecha: string, hora_inicio: string, parte_id = 1): EmergenciaGuardia => ({
  fecha, hora_inicio, parte_id, codigo: `P-${parte_id}`, tipo_acto: '10-0', mando: 'Oficial',
});

describe('selección de emergencias por horario de guardia', () => {
  const fecha = '2026-11-12';
  const siguiente = '2026-11-13';

  it('incluye el rango diurno desde 11:00 hasta 19:59', () => {
    const datos = [emergencia(fecha, '10:59', 1), emergencia(fecha, '11:00', 2), emergencia(fecha, '19:59', 3), emergencia(fecha, '20:00', 4), emergencia(siguiente, '11:30', 5)];
    expect(seleccionarEmergenciasGuardia('Diurna', fecha, datos).map((e) => e.parte_id)).toEqual([2, 3]);
  });

  it('incluye la noche inicial y la mañana siguiente hasta 11:59', () => {
    const datos = [emergencia(fecha, '19:59', 1), emergencia(fecha, '20:00', 2), emergencia(fecha, '23:59', 3), emergencia(siguiente, '00:00', 4), emergencia(siguiente, '04:00', 5), emergencia(siguiente, '11:59', 6), emergencia(siguiente, '12:00', 7)];
    expect(seleccionarEmergenciasGuardia('Nocturna', fecha, datos).map((e) => e.parte_id)).toEqual([2, 3, 4, 5, 6]);
  });

  it('permite el solapamiento de 11:00 a 11:59 en ambas guardias', () => {
    const datos = [emergencia(siguiente, '10:59', 1), emergencia(siguiente, '11:00', 2), emergencia(siguiente, '11:59', 3), emergencia(siguiente, '12:00', 4)];
    expect(seleccionarEmergenciasGuardia('Nocturna', fecha, datos).map((e) => e.parte_id)).toEqual([1, 2, 3]);
    expect(seleccionarEmergenciasGuardia('Diurna', siguiente, datos).map((e) => e.parte_id)).toEqual([2, 3, 4]);
  });

  it('no incluye fechas ajenas ni horas inválidas', () => {
    const datos = [emergencia('2026-11-11', '23:00', 1), emergencia(fecha, '25:00', 2), emergencia('2026-11-14', '04:00', 3)];
    expect(seleccionarEmergenciasGuardia('Nocturna', fecha, datos)).toEqual([]);
  });
});
