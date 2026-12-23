/**
 * Informe personalizado en Excel (.xlsx): una hoja por estadística y una inicial con título, período y filtros.
 * Se escribe el formato OOXML a mano (con jszip, que ya está en el proyecto). Todos los textos van como cadenas compartidas,
 * nunca como fórmulas: un dato que empiece con «=» se ve como texto y no se ejecuta.
 */
import JSZip from 'jszip';
import type { Informe, SeccionDato } from './definicion';
import { tipoCelda } from './formato';
import type { Celda, CifraInf, Col, Contenido, FilaInf, TipoCol } from './tipos';

/** Estilos: índice en `cellXfs` de `styles.xml`. */
const EST = { normal: 0, cabeza: 1, titulo: 2, entero: 3, decimal: 4, pct: 5, fecha: 6, horas: 7, ajuste: 8, negrita: 9, nEntero: 10, nDecimal: 11, nPct: 12, nHoras: 13, nota: 14, enlace: 15, derecha: 16 } as const;
interface CeldaX { v: string | number | null; s: number; /** Hoja interna a la que lleva. */ a?: string }
interface HojaX { nombre: string; filas: CeldaX[][]; anchos: number[]; /** Fila (desde 1) de encabezados que queda fija y con filtro. */ cabeza?: number; ultima?: number }

/** XML 1.0 no admite la mayoría de los caracteres de control. */
const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, (m) => (m.length === 2 ? m : '')).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function letra(i: number): string { let r = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) r = String.fromCharCode(65 + ((n - 1) % 26)) + r; return r; }
/** Fecha de Excel: días desde el 30-12-1899. */
export const serial = (iso: string): number | null => { const t = /^\d{4}-\d{2}-\d{2}/.test(iso) ? Date.parse(iso.slice(0, 10) + 'T00:00:00Z') : NaN; return isNaN(t) ? null : Math.round(t / 864e5) + 25569; };
/** Nombre de hoja válido (31 caracteres, sin []:*?/\ ni apóstrofo en los extremos) y sin repetir, sin distinguir mayúsculas. */
export function nombreHoja(t: string, usados: Set<string>): string {
  const base = t.replace(/[[\]:*?/\\\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '').trim() || 'Hoja';
  for (let i = 1; ; i++) {
    const suf = i > 1 ? ` (${i})` : '', n = Array.from(base).reduce((s, c) => (s.length + c.length + suf.length <= 31 ? s + c : s), '').trim().replace(/'+$/, '') + suf;
    if (!usados.has(n.toLowerCase())) { usados.add(n.toLowerCase()); return n; }
  }
}

const redondo = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
function celda(v: Celda, tipo: TipoCol, total = false): CeldaX {
  if (v == null || v === '') return { v: null, s: total ? EST.negrita : EST.normal };
  if (typeof v === 'string') { const f = tipo === 'fecha' ? serial(v) : null; return f != null ? { v: f, s: EST.fecha } : { v, s: total ? EST.negrita : v.length > 60 ? EST.ajuste : EST.normal }; }
  if (!isFinite(v)) return { v: null, s: EST.normal };
  if (tipo === 'pct') return { v: redondo(v / 100, 5), s: total ? EST.nPct : EST.pct };
  if (tipo === 'horas') return { v: redondo(v / 60, 2), s: total ? EST.nHoras : EST.horas };
  const ent = Number.isInteger(v); return { v: redondo(v, 2), s: total ? (ent ? EST.nEntero : EST.nDecimal) : ent ? EST.entero : EST.decimal };
}
const titCol = (c: Col) => c.t + (c.tipo === 'horas' ? ' (h)' : c.tipo === 'dur' ? ' (min)' : '');
const texto = (v: string, s: number = EST.normal): CeldaX => ({ v, s });
function valorCifra(c: CifraInf): CeldaX { return c.n != null && c.tipo ? celda(c.n, c.tipo) : { v: c.txt, s: EST.derecha }; }
const unidad = (c: CifraInf) => (c.n == null ? '' : c.tipo === 'horas' ? 'horas' : c.tipo === 'dur' ? 'minutos' : '');

/** Datos de una sección como filas; los grupos (personas, partes) van uno bajo otro con una columna que los identifica. */
function datosDe(c: Contenido, prefijo: string | null = null): { cabeza: CeldaX[]; filas: CeldaX[][] } | null {
  const con = (f: CeldaX[]) => (prefijo == null ? f : [texto(prefijo), ...f]);
  if (c.vacio) return null;
  if (c.cifras) { const u = c.cifras.some(unidad), d = c.cifras.some((x) => x.d); return { cabeza: ['Dato', 'Valor', ...(u ? ['Unidad'] : []), ...(d ? ['Detalle'] : [])].map((t) => texto(t, EST.cabeza)), filas: c.cifras.map((x) => con([texto(x.t), valorCifra(x), ...(u ? [texto(unidad(x))] : []), ...(d ? [texto(x.d ?? '')] : [])])) }; }
  if (!c.tabla) return null;
  const { cols, filas, total } = c.tabla, fila = (f: FilaInf, t = false) => con(cols.map((k) => (t && f[k.k] == null ? { v: null, s: EST.negrita } : celda(f[k.k], tipoCelda(f, k), t))));
  return { cabeza: cols.map((k) => texto(titCol(k), EST.cabeza)), filas: [...filas.map((f) => fila(f)), ...(total ? [fila(total, true)] : [])] };
}
function hojaDe(s: SeccionDato, inf: Informe, nombre: string): HojaX {
  const f: CeldaX[][] = [[texto(`${s.n}. ${s.titulo}`, EST.titulo)], [texto(s.aparte || inf.periodo, EST.nota)], ...(s.c.notas ?? []).map((n) => [texto(n, EST.nota)]), []];
  const h: HojaX = { nombre, filas: f, anchos: [] };
  if (s.c.vacio) { f.push([texto(s.c.vacio)]); return h; }
  const g = s.c.grupos, vacias: string[] = [];
  const partes = g ? g.flatMap((x) => { const d = datosDe(x.c, x.titulo); if (!d) { vacias.push(`${x.titulo}: ${x.c.vacio ?? 'sin datos'}`); return []; } return [d]; }) : [datosDe(s.c)!].filter(Boolean);
  vacias.forEach((v) => f.splice(f.length - 1, 0, [texto(v, EST.nota)]));
  if (!partes.length) return h;
  f.push(g ? [texto(s.c.colGrupo ?? 'Grupo', EST.cabeza), ...partes.reduce((a, b) => (b.cabeza.length > a.cabeza.length ? b : a)).cabeza] : partes[0].cabeza);
  h.cabeza = f.length; partes.forEach((p) => f.push(...p.filas)); h.ultima = f.length;
  const n = f[h.cabeza - 1].length;
  h.anchos = Array.from({ length: n }, (_, j) => Math.min(60, Math.max(9, ...f.slice(h.cabeza! - 1).map((r) => { const c = r[j]; return c?.v == null ? 0 : c.s === EST.fecha ? 11 : String(c.v).length + (c.s === EST.cabeza ? 4 : 2); }))));
  return h;
}

function hojaInicial(inf: Informe, hojas: Map<string, string>, nombre: string): HojaX {
  const f: CeldaX[][] = [[texto(inf.titulo, EST.titulo)], [texto(inf.fecha, EST.nota)], [],
    [texto('Desde', EST.negrita), celda(inf.desde, 'fecha')], [texto('Hasta', EST.negrita), celda(inf.hasta, 'fecha')], [texto('Filtros', EST.negrita), texto(inf.filtros.join(' · ') || 'Partes reales, sin otros filtros')], []];
  f.push(['N°', 'Contenido', 'Período o filtros propios'].map((t) => texto(t, EST.cabeza)));
  inf.secciones.forEach((s) => {
    if (s.tipo === 'texto') { if (s.titulo) f.push([texto(''), texto(s.titulo, EST.negrita)]); s.texto.split(/\n+/).filter(Boolean).forEach((p) => f.push([texto(''), texto(p, EST.ajuste)])); return; }
    f.push([{ v: s.n, s: EST.entero }, { v: s.titulo, s: EST.enlace, a: hojas.get(s.id) }, texto(s.aparte)]);
  });
  return { nombre, filas: f, anchos: [10, 70, 44] };
}

export function hojasDe(inf: Informe): HojaX[] {
  const usados = new Set<string>(), inicial = nombreHoja('Informe', usados), nombres = new Map<string, string>(), datos = inf.secciones.filter((s): s is SeccionDato => s.tipo === 'dato');
  datos.forEach((s) => nombres.set(s.id, nombreHoja(`${s.n} ${s.titulo}`, usados)));
  return [hojaInicial(inf, nombres, inicial), ...datos.map((s) => hojaDe(s, inf, nombres.get(s.id)!))];
}

const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PAQ = 'http://schemas.openxmlformats.org/package/2006';
const FMT = { entero: 3, decimal: 164, pct: 165, fecha: 166, horas: 164 };
const estilos = () => {
  const xf = (num: number, font = 0, fill = 0, al = '', borde = 0) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${borde}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${al ? ` applyAlignment="1">${al}</xf>` : '/>'}`;
  const aj = '<alignment vertical="top" wrapText="1"/>';
  return `${CAB}<styleSheet xmlns="${NS}"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="dd\\-mm\\-yyyy"/></numFmts>` +
    '<fonts count="5"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="15"/><name val="Calibri"/><family val="2"/></font><font><i/><sz val="10"/><color rgb="FF595F69"/><name val="Calibri"/><family val="2"/></font><font><u/><sz val="11"/><color rgb="FF14508F"/><name val="Calibri"/><family val="2"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE4EAF2"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF7F8A99"/></bottom><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF7F8A99"/></top><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="17">' +
    [xf(0), xf(0, 1, 2, '<alignment vertical="center" wrapText="1"/>', 1), xf(0, 2), xf(FMT.entero), xf(FMT.decimal), xf(FMT.pct), xf(FMT.fecha, 0, 0, '<alignment horizontal="left"/>'), xf(FMT.horas), xf(0, 0, 0, aj), xf(0, 1, 0, '', 0), xf(FMT.entero, 1, 0, '', 2), xf(FMT.decimal, 1, 0, '', 2), xf(FMT.pct, 1, 0, '', 2), xf(FMT.horas, 1, 0, '', 2), xf(0, 3), xf(0, 4), xf(0, 0, 0, '<alignment horizontal="right"/>')].join('') +
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
};

/** Archivos del libro, por ruta. Separado de la compresión para probarlo. */
export function archivosXlsx(hojas: HojaX[], titulo: string): Record<string, string> {
  const cadenas = new Map<string, number>(); let usos = 0;
  const idx = (s: string) => { usos++; let i = cadenas.get(s); if (i == null) cadenas.set(s, i = cadenas.size); return i; };
  const r: Record<string, string> = {};
  hojas.forEach((h, k) => {
    const enlaces: string[] = [];
    const filas = h.filas.map((f, i) => `<row r="${i + 1}">${f.map((c, j) => {
      const ref = letra(j) + (i + 1);
      if (c.a) enlaces.push(`<hyperlink ref="${ref}" location="${xml(`'${c.a.replace(/'/g, "''")}'!A1`)}" display="${xml(String(c.v))}"/>`);
      if (c.v == null || c.v === '') return c.s ? `<c r="${ref}" s="${c.s}"/>` : '';
      return typeof c.v === 'number' ? `<c r="${ref}" s="${c.s}"><v>${c.v}</v></c>` : `<c r="${ref}" s="${c.s}" t="s"><v>${idx(c.v.slice(0, 32000))}</v></c>`;
    }).join('')}</row>`).join('');
    const n = h.cabeza ? h.filas[h.cabeza - 1].length : 0;
    r[`xl/worksheets/sheet${k + 1}.xml`] = `${CAB}<worksheet xmlns="${NS}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${k ? '' : ' tabSelected="1"'}${h.cabeza ? `><pane ySplit="${h.cabeza}" topLeftCell="A${h.cabeza + 1}" activePane="bottomLeft" state="frozen"/></sheetView>` : '/>'}</sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
      (h.anchos.length ? `<cols>${h.anchos.map((a, j) => `<col min="${j + 1}" max="${j + 1}" width="${a}" customWidth="1"/>`).join('')}</cols>` : '') + `<sheetData>${filas}</sheetData>` +
      (enlaces.length ? `<hyperlinks>${enlaces.join('')}</hyperlinks>` : '') + `<pageSetup orientation="${n > 6 ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  });
  r['xl/sharedStrings.xml'] = `${CAB}<sst xmlns="${NS}" count="${usos}" uniqueCount="${cadenas.size}">${Array.from(cadenas.keys()).map((s) => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join('')}</sst>`;
  r['xl/styles.xml'] = estilos();
  r['xl/workbook.xml'] = `${CAB}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${hojas.map((h, i) => `<sheet name="${xml(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  r['xl/_rels/workbook.xml.rels'] = `${CAB}<Relationships xmlns="${PAQ}/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${hojas.length + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`;
  r['_rels/.rels'] = `${CAB}<Relationships xmlns="${PAQ}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="${PAQ}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  r['docProps/core.xml'] = `${CAB}<cp:coreProperties xmlns:cp="${PAQ}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(titulo)}</dc:title><dc:creator>Portal Zweite</dc:creator></cp:coreProperties>`;
  r['[Content_Types].xml'] = `${CAB}<Types xmlns="${PAQ}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  return r;
}
export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function empaquetarXlsx(inf: Informe): JSZip {
  const z = new JSZip(); Object.entries(archivosXlsx(hojasDe(inf), inf.titulo)).forEach(([k, v]) => z.file(k, v)); return z;
}
export const generarXlsx = (inf: Informe): Promise<Blob> => empaquetarXlsx(inf).generateAsync({ type: 'blob', mimeType: TIPO_XLSX, compression: 'DEFLATE' });
