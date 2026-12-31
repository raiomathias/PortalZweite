/** Texto para comparar en los buscadores: sin tildes, diéresis ni mayúsculas (ñ = n), y con los espacios de más quitados. */
export const plano = (s: unknown): string => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** ¿Alguno de los textos contiene lo buscado? `q` ya viene pasado por `plano`; vacío coincide con todo. */
export const coincide = (q: string, ...textos: unknown[]): boolean => !q || textos.some((t) => plano(t).includes(q));
