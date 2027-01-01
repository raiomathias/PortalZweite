import { describe, expect, it } from 'vitest';
import type { Rol } from '@/api/types';
import { accesosDe, contrasenaAleatoria, seccionesDe } from './accesos';

const roles: Rol[] = [
  { rol: 'ayudante', nombre: 'Ayudante', permisos: ['emergencias', 'estadisticas', 'preselecciones', 'preselecciones_todas'], personas: ['257'], por_cargo: ['300'] },
  { rol: 'oficial', nombre: 'Oficial', permisos: ['emergencias', 'emergencias_editar', 'guardias'], personas: [], por_cargo: ['225'] },
];
const de = (a: ReturnType<typeof accesosDe>) => Object.fromEntries(a.panel.map((x) => [x.p, x.porque]));

describe('accesosDe', () => {
  it('sin nada extra no entra al panel', () => {
    const a = accesosDe({ usuario: '1', permisos: 'Voluntario' }, [], roles);
    expect(a.panel).toEqual([]); expect(seccionesDe(a)).toBe(''); expect(a.inventario).toContain('registrar bitácora');
  });
  it('suma las fuentes y dice cada razón', () => {
    const a = accesosDe({ usuario: '257', permisos: 'Voluntario' }, ['estadisticas', 'guardias'], roles);
    expect(de(a)).toEqual({ preselecciones_todas: ['Grupo Ayudante'], emergencias: ['Grupo Ayudante'], guardias: ['Acceso extra'], estadisticas: ['Acceso extra', 'Grupo Ayudante'] });
    expect(seccionesDe(a)).toBe('Preselecciones, Partes, Guardias, Estadísticas');
  });
  it('el cargo da el grupo y, si es oficial, el inventario de Oficial', () => {
    const a = accesosDe({ usuario: '225', permisos: 'Voluntario' }, [], roles, { clave: '42', nombre: 'Capitán', da: 'Oficial' });
    expect(de(a)).toEqual({ emergencias_editar: ['Cargo Capitán (42)'], guardias: ['Cargo Capitán (42)'] });
    expect(a.inventario).toContain('habilitar conductores');
    expect(de(accesosDe({ usuario: '300', permisos: 'Voluntario' }, [], roles)).estadisticas).toEqual(['Cargo de Ayudante']);
  });
  it('el Administrador puede todo', () => {
    const a = accesosDe({ usuario: '214', permisos: 'Administrador de sistema' }, [], roles);
    expect(seccionesDe(a)).toBe('Todo'); expect(a.inventario).toBe('Todo');
  });
  it('la contraseña inicial es larga y distinta cada vez', () => {
    expect(contrasenaAleatoria()).toMatch(/^[0-9a-f]{64}$/); expect(contrasenaAleatoria()).not.toBe(contrasenaAleatoria());
  });
});
