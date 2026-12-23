import { COLOR_CATEGORIA, colorMaquina, type Categoria } from '@/lib/formato';
import type { ColorSerie } from '@/lib/estadisticas';

const tinte = (v: string, p: number) => `color-mix(in srgb, var(${v}) ${p}%, var(--pz-surf))`;
/** Paleta para series sin color fijo (actos, personas): los cuatro categóricos y sus tonos claros. */
const PALETA = ['var(--pz-c1)', 'var(--pz-c2)', 'var(--pz-c3)', 'var(--pz-c4)', tinte('--pz-c1', 50), tinte('--pz-c2', 55), tinte('--pz-c3', 55)];
const GUARDIA: Record<string, string> = { Nocturna: 'var(--pz-c1)', Diurna: 'var(--pz-c2)' };

/** Traduce el color lógico de una serie a un color del tema. Máquinas y categorías usan siempre el mismo. */
export function colorDe(c?: ColorSerie): string {
  if (!c || c === 'c1') return 'var(--pz-c1)';
  if (c === 'otros') return 'var(--pz-plata)';
  if (c === 'cuartel') return 'var(--pz-c1b)';
  const [tipo, v] = c.split(':');
  if (tipo === 'cat') return COLOR_CATEGORIA[v as Categoria] ?? 'var(--pz-c1)';
  if (tipo === 'maq') return colorMaquina(v);
  if (tipo === 'gt') return GUARDIA[v] ?? 'var(--pz-c1)';
  if (tipo === 'p') return PALETA[+v % PALETA.length];
  return 'var(--pz-c1)';
}
