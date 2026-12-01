/** Códigos de acto de servicio (los mismos nombres que usa el informe de ayudantía) para sugerir al escribir el tipo de acto. */
export const ACTOS: Array<[codigo: string, nombre: string]> = [
  ['10-0-1', 'Inflamación Ducto Em. de Gases'], ['10-0-2', 'Llamado Estructural'], ['10-0-3', 'Llamado Estructural En Altura'],
  ['10-0-4', 'Llamado Estructural Industrial'], ['10-0-5', 'Llamado en Estructura Menor'], ['10-0-6', 'Llamado En Embarcación'],
  ['10-1-1', 'Incendio Vehículo Menor'], ['10-1-3', 'Incendio Vehículo Transporte de Carga'], ['10-2-1', 'Fuego en Basurero'],
  ['10-3-2', 'Rescate de Persona'], ['10-4-1', 'Rescate Vehicular Liviano'], ['10-4-2', 'Resc. Vehic. Pesado o con Mult. Victimas'],
  ['10-4-3', 'Resc. Vehic. Camión con Mat-Pel'], ['10-5-1', 'Derrame Hidrocarburo'], ['10-5-2', 'Incidente con Materiales Peligrosos'],
  ['10-6-1', 'Verificar Olor a Combustible'], ['10-6-2', 'Verificar Fuga u Olor a GLP o GNC'], ['10-6-3', 'Explosión de Gas'],
  ['10-6-4', 'Explosión de Gas con Fuego'], ['10-7', 'Llamado Eléctrico'], ['10-8', 'Llamado No Clasificado'], ['10-9-1', 'Rescate Animal'],
  ['10-9-2', 'Desprendimiento Techumbre'], ['10-9-3', 'Apertura de Inmueble'], ['10-9-5', 'Servicio por Inundación'],
  ['10-9-6', 'Servicio de Entrega de Agua'], ['10-10', 'Incendio Declarado'], ['10-12', 'Apoyo a Otros Cuerpos de Bomberos'],
  ['10-14', 'Simulacro'], ['6-16', 'Falsa Alarma'], ['6-13', 'Movimientos Fuera de Compañía'],
  ['Ejercicio', ''], ['Asamblea', ''], ['Citación', ''],
];
const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Sugerencias para lo escrito: primero los códigos que empiezan igual, luego coincidencias en el nombre. */
export function sugerirActos(texto: string, max = 6): Array<[string, string]> {
  const q = plano(texto.trim());
  if (!q) return ACTOS.slice(0, max);
  const empieza = ACTOS.filter(([c]) => plano(c).startsWith(q));
  const contiene = ACTOS.filter(([c, n]) => !plano(c).startsWith(q) && (plano(c).includes(q) || plano(n).includes(q)));
  return [...empieza, ...contiene].slice(0, max);
}
export const nombreActo = (codigo: string): string | null => ACTOS.find(([c]) => c === codigo.trim())?.[1] || null;
