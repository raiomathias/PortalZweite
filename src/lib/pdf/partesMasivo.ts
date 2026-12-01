/**
 * Generación en masa de los PDF oficiales de partes de emergencia: un ZIP con un PDF por parte, o un solo PDF
 * con todos los partes seguidos. Usa el mismo dibujo que el PDF individual (`parte.ts`).
 */
import * as api from '@/api';
import type { PayloadPdf } from '@/api/types';
import { cargarFondos, crearDocumentoParte, nombreArchivoParte } from './parte';

export type ModoMasivo = 'zip' | 'unico';
export interface ProgresoMasivo { hechos: number; total: number; fallidos: Array<{ id: number; codigo: string; error: string }> }
export interface ParteMasivo { id: number; codigo: string }

/** Pide los datos de cada parte con concurrencia limitada (para no saturar el servidor). */
async function payloads(partes: ParteMasivo[], alAvanzar: (p: ProgresoMasivo) => void, senal?: AbortSignal, paralelo = 4) {
  const res: Array<PayloadPdf | null> = new Array(partes.length).fill(null);
  const prog: ProgresoMasivo = { hechos: 0, total: partes.length, fallidos: [] };
  let sig = 0;
  const trabajador = async () => {
    while (sig < partes.length) {
      if (senal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      const i = sig++;
      try { res[i] = await api.pdPayloadPdf(partes[i].id); }
      catch (e) { prog.fallidos.push({ id: partes[i].id, codigo: partes[i].codigo, error: e instanceof Error ? e.message : String(e) }); }
      prog.hechos++; alAvanzar({ ...prog, fallidos: [...prog.fallidos] });
    }
  };
  await Promise.all(Array.from({ length: Math.min(paralelo, partes.length) }, trabajador));
  if (senal?.aborted) throw new DOMException('Cancelado', 'AbortError');
  return { res, prog };
}

/** Evita nombres repetidos dentro del ZIP. */
function unico(nombre: string, usados: Set<string>): string {
  let n = nombre, k = 2;
  while (usados.has(n)) n = nombre.replace(/\.pdf$/, '') + '_' + k++ + '.pdf';
  usados.add(n); return n;
}

export async function generarPartesMasivo(partes: ParteMasivo[], modo: ModoMasivo, alAvanzar: (p: ProgresoMasivo) => void, senal?: AbortSignal): Promise<{ blob: Blob; fallidos: ProgresoMasivo['fallidos']; incluidos: number }> {
  if (!partes.length) throw new Error('No hay partes para generar.');
  const [{ jsPDF }, fondos] = await Promise.all([import('jspdf'), cargarFondos()]);
  const { res, prog } = await payloads(partes, alAvanzar, senal);
  const validos = res.filter((p): p is PayloadPdf => !!p);
  if (!validos.length) throw new Error('No se pudo obtener la información de ningún parte.');
  if (modo === 'unico') {
    let doc: ReturnType<typeof crearDocumentoParte> | undefined;
    for (const p of validos) { if (senal?.aborted) throw new DOMException('Cancelado', 'AbortError'); doc = crearDocumentoParte(jsPDF, p, fondos, doc); }
    return { blob: new Blob([doc!.output('arraybuffer')], { type: 'application/pdf' }), fallidos: prog.fallidos, incluidos: validos.length };
  }
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip(), usados = new Set<string>();
  for (const p of validos) {
    if (senal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    zip.file(unico(nombreArchivoParte(p), usados), crearDocumentoParte(jsPDF, p, fondos).output('arraybuffer'));
    await new Promise((r) => setTimeout(r, 0)); // deja respirar a la interfaz
  }
  if (prog.fallidos.length) zip.file('NO_INCLUIDOS.txt', 'Partes que no se pudieron generar:\r\n' + prog.fallidos.map((f) => f.codigo + ': ' + f.error).join('\r\n'));
  // Los PDF ya vienen comprimidos: guardarlos sin volver a comprimir es más rápido.
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'STORE' }), fallidos: prog.fallidos, incluidos: validos.length };
}
export const nombreArchivoMasivo = (modo: ModoMasivo, desde: string, hasta: string) => 'Partes_' + desde + '_a_' + hasta + (modo === 'zip' ? '.zip' : '.pdf');
