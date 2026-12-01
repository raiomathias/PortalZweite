import { describe, expect, it } from 'vitest';
import { escribirIntegrante, leerIntegrante } from './guardiaEstado';

describe('estado de integrantes de guardia', () => {
  it('lee los textos de la app anterior', () => {
    expect(leerIntegrante(false, 'Justificado')).toMatchObject({ estado: 'justificada', motivo: '' });
    expect(leerIntegrante(false, 'Falla')).toMatchObject({ estado: 'injustificada', motivo: '' });
    expect(leerIntegrante(false, '')).toMatchObject({ estado: 'apoyo' });
    expect(leerIntegrante(true, 'Llega 23:30')).toEqual({ estado: 'presente', motivo: '', atraso: null, nota: 'Llega 23:30' });
    expect(leerIntegrante(true, 'Justificado')).toMatchObject({ estado: 'presente' }); // de turno manda, como antes
  });
  it('acepta variantes y motivos', () => {
    expect(leerIntegrante(false, 'justificada – Trabajo')).toMatchObject({ estado: 'justificada', motivo: 'Trabajo' });
    expect(leerIntegrante(false, 'Injustificado: no avisó')).toMatchObject({ estado: 'injustificada', motivo: 'no avisó' });
    expect(leerIntegrante(false, 'Justificadamente sí')).toMatchObject({ estado: 'apoyo' });
    expect(leerIntegrante(true, 'Atraso 25 min – tráfico')).toEqual({ estado: 'presente', motivo: '', atraso: 25, nota: 'tráfico' });
    expect(leerIntegrante(true, 'atraso 10')).toMatchObject({ atraso: 10, nota: '' });
  });
  it('ida y vuelta', () => {
    const casos = [
      { deTurno: false, inasistencia: true, justificada: true, motivo: 'Enfermo', atraso: null, nota: '' },
      { deTurno: false, inasistencia: true, justificada: false, motivo: '', atraso: null, nota: '' },
      { deTurno: true, inasistencia: false, justificada: false, motivo: '', atraso: 15, nota: 'Avisó' },
      { deTurno: true, inasistencia: false, justificada: false, motivo: '', atraso: null, nota: 'Llega 23:30' },
      { deTurno: false, inasistencia: false, justificada: false, motivo: '', atraso: null, nota: 'Apoya en radio' },
    ];
    expect(escribirIntegrante(casos[0])).toEqual({ deTurno: false, observacion: 'Justificado – Enfermo' });
    expect(escribirIntegrante(casos[1])).toEqual({ deTurno: false, observacion: 'Falla' });
    expect(escribirIntegrante(casos[2])).toEqual({ deTurno: true, observacion: 'Atraso 15 min – Avisó' });
    for (const c of casos) {
      const g = escribirIntegrante(c), l = leerIntegrante(g.deTurno, g.observacion);
      expect(l.estado).toBe(c.inasistencia ? (c.justificada ? 'justificada' : 'injustificada') : c.deTurno ? 'presente' : 'apoyo');
      expect(l.atraso ?? null).toBe(c.atraso);
    }
  });
  it('un comentario que parece estado no cambia el estado', () => {
    const g = escribirIntegrante({ deTurno: false, inasistencia: false, justificada: false, motivo: '', atraso: null, nota: 'Falla de radio en la cabina' });
    expect(leerIntegrante(g.deTurno, g.observacion).estado).toBe('apoyo');
    const h = escribirIntegrante({ deTurno: true, inasistencia: false, justificada: false, motivo: '', atraso: null, nota: 'Atraso 5 de la máquina' });
    expect(leerIntegrante(h.deTurno, h.observacion)).toMatchObject({ estado: 'presente', atraso: null, nota: 'Atraso 5 de la máquina' });
  });
});
