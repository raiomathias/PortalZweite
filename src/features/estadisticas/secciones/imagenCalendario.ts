/** Imagen PNG del calendario tal como se ve (mes, semana o lista). */
import { toBlob } from 'html-to-image';
import type { VistaCal } from '@/lib/calendarioGuardias';

/** Captura el nodo completo (también lo que queda fuera por el desplazamiento horizontal), sin los elementos marcados con `data-sin-imagen`. */
export async function imagenCalendario(nodo: HTMLElement): Promise<Blob> {
  await document.fonts?.ready;
  const fondo = getComputedStyle(nodo).backgroundColor || getComputedStyle(document.body).backgroundColor;
  const opciones = {
    width: nodo.scrollWidth, height: nodo.scrollHeight, pixelRatio: 2, cacheBust: false, backgroundColor: fondo,
    filter: (n: HTMLElement) => !(n instanceof HTMLElement && n.hasAttribute('data-sin-imagen')),
  };
  // La primera pasada a veces sale sin las fuentes o imágenes incrustadas (Safari); la segunda ya las tiene.
  await toBlob(nodo, opciones).catch(() => null);
  const blob = await toBlob(nodo, opciones);
  if (!blob) throw new Error('No se pudo crear la imagen');
  return blob;
}

/** «calendario-guardias-mes-2026-09.png», «…-semana-2026-09-13.png», «…-lista-2026-09-01_2026-09-30.png». */
export function nombreImagen(vista: VistaCal, p: { desde: string; hasta: string }): string {
  const sufijo = vista === 'mes' ? p.desde.slice(0, 7) : vista === 'semana' ? p.desde : `${p.desde}_${p.hasta}`;
  return `calendario-guardias-${vista}-${sufijo}.png`;
}
