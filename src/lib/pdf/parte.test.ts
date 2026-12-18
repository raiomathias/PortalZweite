/**
 * El formato oficial del parte no puede cambiar: se ejecuta el generador anterior (legacy/parte-pdf.js) y el portado
 * con el mismo payload y se compara la secuencia completa de llamadas de dibujo.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { jsPDF as JsPDFReal } from 'jspdf';
import type { PayloadPdf } from '@/api/types';
import { CASILLAS, crearDocumentoParte, nombreArchivoParte } from './parte';

const require = createRequire(import.meta.url);
const raiz = (r: string) => fileURLToPath(new URL('../../../' + r, import.meta.url));
const RPC = require('../../../docs/ui-mock/rpc.js') as { handle: (n: string, a?: Record<string, unknown>) => any };

interface Legacy { crearDocumento: (J: unknown, P: unknown, fondos: unknown) => any; nombreArchivo: (P: unknown) => string; CASILLAS: Record<string, [number, number]> }
/** Carga el script de navegador (`window.PZParte`) con un `window` falso. */
function cargarLegacy(): Legacy {
  const ventana: { PZParte?: Legacy } = {};
  vm.runInNewContext(readFileSync(raiz('legacy/parte-pdf.js'), 'utf8'), { window: ventana });
  if (!ventana.PZParte) throw new Error('legacy/parte-pdf.js no definió window.PZParte');
  return ventana.PZParte;
}
const legacy = cargarLegacy();

type Llamada = [string, ...unknown[]];
/** jsPDF falso: registra cada llamada con sus argumentos. Mide el texto de forma determinista. */
function crearEspia() {
  const llamadas: Llamada[] = [];
  class Falso {
    private tam = 16;
    constructor(opciones: unknown) { llamadas.push(['new', opciones]); }
    setFontSize(n: number) { this.tam = n; llamadas.push(['setFontSize', n]); }
    getTextWidth(s: string) { return [...s].reduce((a, c) => a + (c === ' ' ? 0.28 : /[A-ZÁÉÍÓÚÑ]/.test(c) ? 0.67 : 0.5), 0) * this.tam; }
    splitTextToSize(s: string, maxW: number) {
      llamadas.push(['splitTextToSize', s, maxW]);
      const lineas: string[] = []; let actual = '';
      for (const p of String(s).split(' ')) {
        const cand = actual ? actual + ' ' + p : p;
        if (actual && this.getTextWidth(cand) > maxW) { lineas.push(actual); actual = p; } else actual = cand;
      }
      if (actual) lineas.push(actual);
      return lineas;
    }
  }
  for (const m of ['addImage', 'setFont', 'setTextColor', 'setFillColor', 'setDrawColor', 'setLineWidth', 'setLineCap', 'rect', 'text', 'line', 'circle', 'addPage']) {
    (Falso.prototype as any)[m] = function (...args: unknown[]) { llamadas.push([m, ...args]); return this; };
  }
  return { Falso, llamadas };
}
function dibujar(fn: (J: any, P: any, f: any) => unknown, payload: unknown): Llamada[] {
  const { Falso, llamadas } = crearEspia();
  fn(Falso, payload, ['FONDO-1', 'FONDO-2']);
  return JSON.parse(JSON.stringify(llamadas));
}

const partes: Array<{ id: number; codigo: string }> = RPC.handle('pd_admin_emergencias', { p_pruebas: 'todas' });
const payloadDe = (id: number): PayloadPdf => RPC.handle('pd_payload_pdf', { p_id: id });
/** El generador anterior no conoce «cubrió cuartel» (todo X): para compararlos se quita esa lista del payload. */
const sinCuartel = (P: PayloadPdf): PayloadPdf => { const r = { ...P }; delete r.asistenciaCuartel; return r; };

const LARGO = 'Incendio estructural de gran magnitud con propagación a viviendas colindantes y cables energizados en la vía pública. ';
const EXIGENTE: PayloadPdf = {
  ...payloadDe(partes[0].id),
  idParte: '2026-999', filaReporte: '999', fechaInicio: '2026-11-27', horaInicio: '03:05', horaTermino: '23:59', horaCierreParte: '00:10',
  mandoCBPM: 'Comandante del Cuerpo de Bomberos de Puerto Montt K-1', mandoCompania: '225',
  maquinas: 'B-1, B-3, B-4, BX-1, R-1, M-6, H-5, Q-3, K-1, Z-6, B-5, B-6, B-7, RX-8, H-9, B-10, B-11',
  tipoActo: '10-0-4 Llamado Estructural Industrial con Materiales Peligrosos', direccion: 'Avenida Presidente Ibáñez 1234, esquina Los Ñirres, Población Ángel Custodio, sector Mirasol Alto, frente al N.º 99',
  ciudad: 'Puerto Montt (Alerce Norte)', propietarioRut: 'María José Fernández-González de la Cuadra y Compañía Limitada · 76.543.210-K', encargadoRut: '  Juan   Pérez\n12.345.678-9 ',
  contacto: '+56 9 8765 4321 / +56 65 222 3344', observacionesAntecedentes: LARGO.repeat(4),
  bombaInterna: 'B-2,  HX-2', observacionesMaterialMayor: LARGO.repeat(2),
  conductorB2: 'Matías Schwerter Paredes (225)', kmSalidaB2: '10200', kmRegresoB2: '10231', materialMenorB2: 'Manguera 52 mm x2, Manguera 70 mm x3, Pitón Elkhart x1, ERA x4, Halligan x1, Cámara térmica x1, Escala 2 cuerpos x1, Gemelo x2, Llave de grifo x1, Traspaso x2',
  conductorH2: '', kmRegresoH2: 55210, materialMenorH2: null,
  conductorHX2: 'Conductor de nombre extraordinariamente largo para forzar la reducción del tamaño (299)', kmRegresoHX2: '', materialMenorHX2: 'Motosierra x1',
  asistenciaClaves: [...Object.keys(legacy.CASILLAS), '225', ' 211 ', 'NO-EXISTE', null, 'Asp-1'],
  sesion: { nombre: 'Nombre De Responsable Bastante Largo Para Reducir Tamaño', clave: '225' },
  nombresPorClave: { '225': 'Matías Alejandro Schwerter Paredes de la Fuente y Larraín' },
} as unknown as PayloadPdf;

describe('PDF del parte (portado de legacy/parte-pdf.js)', () => {
  it('conserva las casillas de asistencia', () => {
    expect(CASILLAS).toEqual(JSON.parse(JSON.stringify(legacy.CASILLAS)));
  });

  it('dibuja exactamente lo mismo que el generador anterior para todos los partes de ejemplo', () => {
    expect(partes.length).toBeGreaterThan(100);
    for (const p of partes) {
      const payload = sinCuartel(payloadDe(p.id));
      const esperado = dibujar(legacy.crearDocumento, payload);
      expect(esperado.filter((l) => l[0] === 'text').length, p.codigo).toBeGreaterThan(5);
      expect(dibujar(crearDocumentoParte, payload), p.codigo).toEqual(esperado);
      expect(nombreArchivoParte(payload)).toBe(legacy.nombreArchivo(payload));
    }
  });

  it('dibuja lo mismo con textos largos, las tres unidades y claves repetidas o desconocidas', () => {
    const esperado = dibujar(legacy.crearDocumento, EXIGENTE);
    const obtenido = dibujar(crearDocumentoParte, EXIGENTE);
    expect(obtenido).toEqual(esperado);
    expect(obtenido.filter((l) => l[0] === 'line').length).toBe(Object.keys(CASILLAS).length * 2);
    expect(obtenido.some((l) => l[0] === 'text' && String(l[1]).endsWith('…'))).toBe(true);
    expect(nombreArchivoParte(EXIGENTE)).toBe(legacy.nombreArchivo(EXIGENTE));
  });

  it('marca con O (círculo) a quien cubrió cuartel y con X al resto', () => {
    const [a, b, c] = Object.keys(CASILLAS);
    const P = { ...EXIGENTE, asistenciaClaves: [a, b, c], asistenciaCuartel: [b, 'NO-EXISTE', null] } as unknown as PayloadPdf;
    const ll = dibujar(crearDocumentoParte, P);
    const circulos = ll.filter((l) => l[0] === 'circle');
    expect(circulos).toEqual([['circle', CASILLAS[b][0], CASILLAS[b][1], 4, 'S']]);
    expect(ll.filter((l) => l[0] === 'line').length).toBe(4);
    // Sin cuartel, idéntico al generador anterior.
    const solo = { ...P, asistenciaCuartel: [] } as unknown as PayloadPdf;
    expect(dibujar(crearDocumentoParte, solo)).toEqual(dibujar(legacy.crearDocumento, solo));
  });

  it('dibuja lo mismo con un payload vacío o nulo', () => {
    for (const P of [{}, null, { asistenciaClaves: [], sesion: null }]) {
      expect(dibujar(crearDocumentoParte, P)).toEqual(dibujar(legacy.crearDocumento, P));
      expect(nombreArchivoParte(P as PayloadPdf)).toBe(legacy.nombreArchivo(P));
    }
  });

  it('con el jsPDF real produce un PDF idéntico byte a byte (mismos fondos oficiales)', () => {
    const fondos = [1, 2].map((n) => 'data:image/jpeg;base64,' + readFileSync(raiz(`public/parte-fondo-${n}.jpg`)).toString('base64')) as [string, string];
    // Los fondos publicados son los mismos del formulario anterior.
    for (const n of [1, 2]) expect(readFileSync(raiz(`public/parte-fondo-${n}.jpg`)).equals(readFileSync(raiz(`legacy/parte-fondo-${n}.jpg`)))).toBe(true);
    const limpio = (doc: any) => String(doc.output()).replace(/\/CreationDate \(.*?\)/g, '').replace(/\/ID \[.*?\]/g, '');
    for (const payload of [sinCuartel(payloadDe(partes[0].id)), sinCuartel(payloadDe(partes[partes.length - 1].id)), EXIGENTE]) {
      const a = limpio(legacy.crearDocumento(JsPDFReal, payload, fondos));
      const b = limpio(crearDocumentoParte(JsPDFReal, payload, fondos));
      expect(b.length).toBeGreaterThan(100_000);
      expect(b === a).toBe(true);
    }
  });
});
