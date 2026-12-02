import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { crearXlsx, hojaXml, letraColumna, nombreHoja } from './excel';

describe('excel', () => {
  it('nombra las columnas como Excel', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(letraColumna)).toEqual(['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
  });
  it('limpia el nombre de la hoja', () => {
    expect(nombreHoja('Auditoría: inventario/2026 [x]')).toBe('Auditoría  inventario 2026  x');
    expect(nombreHoja('')).toBe('Hoja1');
    expect(nombreHoja('x'.repeat(40))).toHaveLength(31);
  });
  it('escribe texto, números y vacíos, y escapa XML', () => {
    const x = hojaXml({ nombre: 'H', columnas: ['Nombre', 'Km'], filas: [['B-2 <A&B> "x"', 53296], [null, undefined], ['\u0001ok', 0]] });
    expect(x).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Nombre</t></is></c>');
    expect(x).toContain('B-2 &lt;A&amp;B&gt; &quot;x&quot;');
    expect(x).toContain('<c r="B2"><v>53296</v></c>');
    expect(x).toContain('<row r="3"></row>');
    expect(x).toContain('<c r="B4"><v>0</v></c>');
    expect(x).toContain('>ok<');
    expect(x).toContain('<autoFilter ref="A1:B4"/>');
  });
  it('arma un .xlsx válido (zip con las partes obligatorias)', async () => {
    const blob = await crearXlsx({ nombre: 'Material mayor', columnas: ['Carro'], filas: [['B-2'], ['H-2']] });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']));
    expect(await zip.file('xl/workbook.xml')!.async('string')).toContain('name="Material mayor"');
    expect(await zip.file('xl/worksheets/sheet1.xml')!.async('string')).toContain('>H-2<');
  });
});
