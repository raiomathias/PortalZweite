import { toBlob } from 'html-to-image';

/** Imagen en formato historia (1080 × 1920) a partir del nodo fijo de 360 × 640. */
export async function imagenDe(nodo: HTMLElement): Promise<Blob> {
  await document.fonts?.ready;
  const opciones = { width: 360, height: 640, pixelRatio: 3, cacheBust: false, backgroundColor: '#061428' };
  // La primera pasada a veces sale sin las imágenes incrustadas (Safari); la segunda ya las tiene en caché.
  await toBlob(nodo, opciones).catch(() => null);
  const blob = await toBlob(nodo, opciones);
  if (!blob) throw new Error('No se pudo crear la imagen');
  return blob;
}

export type ResultadoCompartir = 'compartido' | 'descargado' | 'cancelado' | 'reintentar';

/**
 * Abre el menú «Compartir» del teléfono (ahí aparecen Instagram, WhatsApp, etc.).
 * Si el navegador no puede compartir archivos (computador), descarga la imagen.
 * `reintentar`: el navegador exigió un toque nuevo (Safari, si la imagen tardó en generarse).
 */
export function compartirImagen(blob: Blob, nombreArchivo: string, titulo: string): Promise<ResultadoCompartir> {
  return compartirArchivo(new File([blob], nombreArchivo, { type: 'image/png' }), titulo);
}

/** Igual que `compartirImagen`, para cualquier archivo (p. ej. el video de la historia). */
export async function compartirArchivo(archivo: File, titulo: string): Promise<ResultadoCompartir> {
  const nombreArchivo = archivo.name;
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: titulo });
      return 'compartido';
    } catch (e) {
      const n = (e as DOMException)?.name;
      if (n === 'AbortError') return 'cancelado';
      if (n === 'NotAllowedError') return 'reintentar';
      // Otro error: se descarga como respaldo.
    }
  }
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url; a.download = nombreArchivo;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'descargado';
}

/** «segunda-2026-217-guardias.png»: solo letras, números, puntos y guiones. */
export function nombreArchivo(anio: number, clave: string, lamina: string): string {
  return `segunda-${anio}-${clave}-${lamina}.png`.replace(/[^\w.-]+/g, '-');
}
