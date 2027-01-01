import { describe, expect, it } from 'vitest';
import { feriadosDe } from './feriados';
import { diasDeGuardia, seleccionarEmergenciasGuardia } from './guardiaEmergencias';
import { cubreMomento, guardiaDelMomento, guardiaPropuesta, horarioDe, horarioHabitual, intervaloGuardia } from './guardiaHorario';

describe('horario de las guardias', () => {
  it('la nocturna termina a las 07:00, o a las 11:00 si la mañana es de fin de semana o feriado', () => {
    expect(horarioHabitual('Nocturna', '2026-11-11')).toEqual({ ingreso: '20:00', egreso: '07:00' }); // miércoles → jueves
    expect(horarioHabitual('Nocturna', '2026-11-13').egreso).toBe('11:00'); // viernes → sábado
    expect(horarioHabitual('Nocturna', '2026-11-14').egreso).toBe('11:00'); // sábado → domingo
    expect(horarioHabitual('Nocturna', '2026-11-15').egreso).toBe('07:00'); // domingo → lunes
    expect(horarioHabitual('Nocturna', '2026-12-31').egreso).toBe('11:00'); // jueves → 1 de enero
  });
  it('la diurna va por defecto de 12:00 a 20:00', () => expect(horarioHabitual('Diurna', '2026-11-12')).toEqual({ ingreso: '12:00', egreso: '20:00' }));
  it('usa las horas propias si la guardia las tiene', () => {
    expect(horarioDe({ tipo: 'Nocturna', fecha: '2026-11-11', hora_egreso: '09:30' })).toEqual({ ingreso: '20:00', egreso: '09:30' });
  });
  it('intervalo con cruce de medianoche y nocturna que empieza de madrugada', () => {
    expect(intervaloGuardia('Nocturna', '2026-11-11', { ingreso: '20:00', egreso: '07:00' })).toEqual({ inicio: '2026-11-11T20:00', fin: '2026-11-12T07:00' });
    expect(intervaloGuardia('Nocturna', '2026-11-11', { ingreso: '01:00', egreso: '07:00' })).toEqual({ inicio: '2026-11-12T01:00', fin: '2026-11-12T07:00' });
  });
  it('después de medianoche propone la nocturna de ayer', () => {
    expect(guardiaDelMomento('2026-11-12', '02:00')).toEqual({ fecha: '2026-11-11', tipo: 'Nocturna' });
    expect(guardiaDelMomento('2026-11-12', '08:00')).toEqual({ fecha: '2026-11-12', tipo: 'Diurna' });
    expect(guardiaDelMomento('2026-11-14', '10:59')).toEqual({ fecha: '2026-11-13', tipo: 'Nocturna' });
    expect(guardiaDelMomento('2026-11-14', '11:00')).toEqual({ fecha: '2026-11-14', tipo: 'Diurna' });
    expect(guardiaDelMomento('2026-11-12', '20:00')).toEqual({ fecha: '2026-11-12', tipo: 'Nocturna' });
  });
  it('propone la noche anterior mientras falte registrarla, hasta las 20:00', () => {
    expect(guardiaPropuesta('2026-11-12', '10:30', true)).toEqual({ fecha: '2026-11-11', tipo: 'Nocturna' });
    expect(guardiaPropuesta('2026-11-12', '19:59', true)).toEqual({ fecha: '2026-11-11', tipo: 'Nocturna' });
    expect(guardiaPropuesta('2026-11-12', '10:30', false)).toEqual({ fecha: '2026-11-12', tipo: 'Diurna' });
    expect(guardiaPropuesta('2026-11-12', '20:00', true)).toEqual({ fecha: '2026-11-12', tipo: 'Nocturna' });
    expect(guardiaPropuesta('2026-11-12', '02:00', false)).toEqual({ fecha: '2026-11-11', tipo: 'Nocturna' });
  });
  it('reconoce la guardia en curso a una hora, también con horario especial', () => {
    expect(cubreMomento({ tipo: 'Nocturna', fecha: '2026-11-11' }, '2026-11-12', '02:10')).toBe(true);
    expect(cubreMomento({ tipo: 'Nocturna', fecha: '2026-11-11' }, '2026-11-12', '07:00')).toBe(false);
    expect(cubreMomento({ tipo: 'Nocturna', fecha: '2026-11-11', hora_egreso: '09:30' }, '2026-11-12', '07:00')).toBe(true);
    expect(cubreMomento({ tipo: 'Diurna', fecha: '2026-11-12' }, '2026-11-12', '20:00')).toBe(false);
  });
  it('un horario especial suma los partes de ese rango', () => {
    const e = (fecha: string, hora_inicio: string, parte_id: number) => ({ fecha, hora_inicio, parte_id, codigo: '', tipo_acto: '', mando: '' });
    const l = [e('2026-11-12', '08:30', 1), e('2026-11-12', '12:00', 2), e('2026-11-12', '22:00', 3)];
    expect(seleccionarEmergenciasGuardia('Diurna', '2026-11-12', l, { ingreso: '08:00', egreso: '21:00' }).map((x) => x.parte_id)).toEqual([1, 2]);
    expect(diasDeGuardia('Diurna', '2026-11-12')).toEqual(['2026-11-12']);
    expect(diasDeGuardia('Diurna', '2026-11-12', { ingreso: '12:00', egreso: '02:00' })).toEqual(['2026-11-12', '2026-11-13']);
  });
});

describe('feriados de Chile', () => {
  it('2026 completo', () => expect(Array.from(feriadosDe(2026)).sort()).toEqual([
    '2026-01-01', '2026-04-03', '2026-04-04', '2026-05-01', '2026-05-21', '2026-06-21', '2026-06-29', '2026-07-16', '2026-08-15',
    '2026-09-18', '2026-09-19', '2026-10-12', '2026-10-31', '2026-11-01', '2026-12-08', '2026-12-25',
  ]));
  it('traslados y puentes', () => {
    expect(feriadosDe(2025).has('2025-06-20')).toBe(true);
    expect(feriadosDe(2024).has('2024-09-20')).toBe(true); // 19 de septiembre jueves
    expect(feriadosDe(2023).has('2023-10-27')).toBe(true); // 31 de octubre martes
    expect(feriadosDe(2023).has('2023-10-09')).toBe(true); // 12 de octubre jueves
    expect(feriadosDe(2027).has('2027-09-17')).toBe(true); // 17 de septiembre viernes
  });
});
