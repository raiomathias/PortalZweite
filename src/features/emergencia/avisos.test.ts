import { describe, expect, it } from 'vitest';
import { avisosDelParte, duracion, partesParecidos, textoDuracion } from './avisos';
import { formVacio, type FormEmergencia } from './modelo';

const f = (p: Partial<FormEmergencia>) => ({ ...formVacio(), fecha: '2026-11-27', ...p });
const ids = (x: FormEmergencia, ahora = '2026-11-28T12:00') => avisosDelParte(x, ahora, []).map((a) => a.id);
describe('avisos del parte', () => {
  it('duración, también cruzando la medianoche', () => {
    expect(duracion(f({ horaInicio: '23:40', horaTermino: '00:35' }))).toBe(55);
    expect(duracion(f({ horaInicio: '23:40', horaTermino: '' }))).toBeNull();
    expect([5, 60, 1420].map(textoDuracion)).toEqual(['5 min', '1 h', '23 h 40 min']);
    expect(ids(f({ horaInicio: '02:10', horaTermino: '01:50' }))).toEqual(['duracion']);
    expect(ids(f({ horaInicio: '02:10', horaTermino: '02:10' }))).toEqual(['duracion']);
    expect(ids(f({ horaInicio: '02:10', horaTermino: '10:10' }))).toEqual([]);
  });
  it('avisa si la hora aún no llega', () => expect(ids(f({ horaInicio: '23:40' }), '2026-11-27T01:00')).toEqual(['futuro']));
  it('kilometraje: menor, excesivo, con puntos de miles; ignora máquinas sin marcar', () => {
    const con = (kmSalida: string, kmRegreso: string, activa = true) => { const x = f({}); x.unidades['B-2'] = { ...x.unidades['B-2'], activa, kmSalida, kmRegreso }; return ids(x); };
    expect(con('45210', '45100')).toEqual(['km-B-2']);
    expect(con('45210', '45510')).toEqual(['km-B-2']);
    expect(con('45.210', '45222')).toEqual([]);
    expect(con('45210', '45100', false)).toEqual([]);
    expect(con('', '45100')).toEqual([]);
  });
  it('parte parecido: hasta 20 minutos de diferencia', () => {
    const e = (hora_inicio: string) => ({ parte_id: 1, codigo: 'X', hora_inicio, tipo_acto: '10-0-1', mando: '42' });
    expect(partesParecidos({ horaInicio: '15:20' }, [e('15:40'), e('15:41'), e('15:00:00')]).length).toBe(2);
    expect(partesParecidos({ horaInicio: '' }, [e('15:40')])).toEqual([]);
  });
});
