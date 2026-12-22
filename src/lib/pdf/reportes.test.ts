/** Los informes de la subsección «PDFs» se generan sin errores con los datos de ejemplo y usan la hoja oficial. */
import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ItemInventario, ParteAdmin, StatsDatos } from '@/api/types';
import { FILTROS_INICIALES, filtrar, prep } from '@/lib/estadisticas';
import type { Libs } from './hoja';
import * as R from './reportes';

const require = createRequire(import.meta.url);
vi.mock('@/api', async () => {
  const { createRequire: cr } = await import('node:module');
  const rpc = cr(import.meta.url)('../../../docs/ui-mock/rpc.js');
  return { pdPayloadPdf: async (id: number) => { if (id === -1) throw new Error('sin acceso'); return rpc.handle('pd_payload_pdf', { p_id: id }); } };
});
const RPC = require('../../../docs/ui-mock/rpc.js') as { handle: (n: string, a?: Record<string, unknown>) => any };
const libs: Libs = { jsPDF, autoTable: autoTable as unknown as Libs['autoTable'] };
const d = prep(RPC.handle('pd_admin_stats_datos') as StatsDatos);
const F = filtrar(d, { ...FILTROS_INICIALES, desde: '2026-01-01', hasta: '2026-11-27' });
const o = { desde: '2026-01-01', hasta: '2026-11-27', fechaTexto: 'Puerto Montt, 27 de Noviembre 2026', firmas: ['Ayudante', 'Capitán'] };
const inventario = RPC.handle('obtener_datos_iniciales').inventario as ItemInventario[];
const partesAdmin = RPC.handle('pd_admin_emergencias', { p_desde: o.desde, p_hasta: o.hasta, p_pruebas: 'reales' }) as ParteAdmin[];

const ok = (doc: ReturnType<typeof R.pdfLibroPartes>, minPaginas = 1) => {
  expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(minPaginas);
  expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(20_000); // incluye el membrete
};

describe('informes PDF', () => {
  it('ficha de voluntario', () => { ok(R.pdfFichaVoluntario(libs, d, F, '225', o)); });
  it('ficha de voluntario sin asistencias', () => { ok(R.pdfFichaVoluntario(libs, d, filtrar(d, { ...FILTROS_INICIALES, desde: '2031-01-01', hasta: '2031-01-31' }), '225', o)); });
  it('nómina de asistencia (varias páginas, incluye a todo el personal en lista)', () => { ok(R.pdfNominaAsistencia(libs, d, F, o), 2); });
  it('libro de guardias', () => { ok(R.pdfLibroGuardias(libs, d, F, o), 3); });
  it('resumen de guardias', () => { ok(R.pdfResumenGuardias(libs, d, F, o)); });
  it('libro de partes, con y sin mando de compañía', () => {
    ok(R.pdfLibroPartes(libs, d, F, null, o), 3);
    const extra = new Map(partesAdmin.map((p) => [p.id, { mando: p.mando_compania, ciudad: p.ciudad }]));
    ok(R.pdfLibroPartes(libs, d, F, extra, o), 3);
  });
  it('movimiento de máquinas', () => { ok(R.pdfMovimientoMaquinas(libs, d, partesAdmin, o), 2); });
  it('movimiento de máquinas: el conductor rentado solo sale en «Salidas por conductor» si se pide', () => {
    const tablas = (conRentado: boolean) => {
      const bodies: unknown[][][] = [];
      const spy: Libs = { jsPDF, autoTable: ((doc: unknown, op: { body: unknown[][] }) => { bodies.push(op.body); return (autoTable as unknown as Libs['autoTable'])(doc as never, op as never); }) as Libs['autoTable'] };
      ok(R.pdfMovimientoMaquinas(spy, d, partesAdmin, { ...o, conRentado }), 2);
      return bodies;
    };
    const filaRentado = (b: unknown[][][]) => b[1].find((r) => r[1] === '262');
    expect(partesAdmin.some((p) => (p.unidades || []).some((u) => u.conductor === '262'))).toBe(true);
    expect(filaRentado(tablas(false))).toBeUndefined();
    expect(String(filaRentado(tablas(true))?.[0])).toMatch(/\(rentado\)$/);
  });
  it('inventario por carro (una y todas las máquinas)', () => {
    ok(R.pdfInventarioCarro(libs, inventario, ['B-2'], { ...o, hoy: '2026-11-27' }));
    ok(R.pdfInventarioCarro(libs, inventario, ['B-2', 'HX-2', 'H-2'], { ...o, hoy: '2026-11-27' }), 3);
  });
  it('material no operativo y cargas', () => { ok(R.pdfMaterialNoOperativo(libs, inventario, { ...o, hoy: '2026-11-27' })); });
  it('firmas: de cero a tres', () => {
    for (const firmas of [[], ['Capitán'], ['Ayudante', 'Capitán'], ['Teniente de Máquinas', 'Ayudante', 'Capitán'], ['  ', '']]) ok(R.pdfResumenGuardias(libs, d, F, { ...o, firmas }));
  });
});

describe('kilómetros recorridos', () => {
  it('calcula y descarta datos incoherentes', () => {
    expect(R.kmRecorridos('61240', '61252')).toBe(12);
    expect(R.kmRecorridos('61.240', '61.252,5')).toBe(12.5);
    expect(R.kmRecorridos('61252', '61240')).toBeNull();
    expect(R.kmRecorridos('', '61240')).toBeNull();
    expect(R.kmRecorridos('100', '5000')).toBeNull();
  });
  it('nombre de archivo sin tildes ni espacios', () => {
    expect(R.nombreArchivo('Libro de Guardias', '2026-01-01', '2026-11-27')).toBe('Libro_de_Guardias_2026-01-01_a_2026-11-27.pdf');
    expect(R.nombreArchivo('Ficha · Matías Schwerter')).toBe('Ficha_Matias_Schwerter.pdf');
  });
});

describe('partes en masa', () => {
  const raiz = (r: string) => fileURLToPath(new URL('../../../' + r, import.meta.url));
  vi.stubGlobal('fetch', async (u: string) => {
    const n = /parte-fondo-(\d)\.jpg/.exec(u)![1];
    const b = readFileSync(raiz(`public/parte-fondo-${n}.jpg`));
    return new Response(b);
  });
  const ids = d.partes.slice(-6).map((p) => ({ id: p.id, codigo: p.c }));

  it('un solo PDF: dos hojas por parte y los fondos no se repiten', async () => {
    const { generarPartesMasivo } = await import('./partesMasivo');
    const avances: number[] = [];
    const r = await generarPartesMasivo(ids, 'unico', (p) => avances.push(p.hechos));
    expect(r.incluidos).toBe(6);
    expect(avances.at(-1)).toBe(6);
    const pdf = Buffer.from(await r.blob.arrayBuffer()).toString('latin1');
    expect((pdf.match(/\/Type \/Page\b/g) || []).length).toBe(12);
    expect((pdf.match(/\/Subtype \/Image/g) || []).length).toBe(2); // mismas dos imágenes de fondo, reutilizadas
  });
  it('ZIP: un PDF por parte e informe de los que fallaron', async () => {
    const { generarPartesMasivo } = await import('./partesMasivo');
    const r = await generarPartesMasivo([...ids, { id: -1, codigo: 'X-1' }], 'zip', () => {});
    expect(r.incluidos).toBe(6);
    expect(r.fallidos.map((f) => f.codigo)).toEqual(['X-1']);
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await r.blob.arrayBuffer());
    const nombres = Object.keys(zip.files);
    expect(nombres.filter((n) => n.endsWith('.pdf'))).toHaveLength(6);
    expect(nombres).toContain('NO_INCLUIDOS.txt');
  });
  it('se puede cancelar', async () => {
    const { generarPartesMasivo } = await import('./partesMasivo');
    const c = new AbortController(); c.abort();
    await expect(generarPartesMasivo(ids, 'zip', () => {}, c.signal)).rejects.toThrow(/Cancelado/);
  });
});
