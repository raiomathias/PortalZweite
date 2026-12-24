import { createRequire } from 'node:module';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import at from 'jspdf-autotable';
import { describe, expect, it } from 'vitest';
import { FILTROS_INICIALES, filtrar, nf, personasTabla, prep, sGuardias, sMaquinas, sResumen, type DatosStats, type Kpi } from '../estadisticas';
import { hastaHoy } from '../estadisticasVistas';
import { resumenHoras } from '../horasHombre';
import type { Libs } from '../pdf/hoja';
import { pdfPersonalizado, soloLatino } from '../pdf/personalizado';
import { INDICE } from '../seccionesEstadisticas';
import { CATALOGO, estadistica } from './catalogo';
import { bloqueDe, contenidoDe, defVacia, fechasPeriodo, filtrosDe, leerDefinicion, nuevoId, paraPlantilla, periodoDe, prepararInforme, resumenBloque, textoPeriodo, type BloqueDato, type DefInforme } from './definicion';
import { dibujar } from './dibujo';
import { empaquetarXlsx, letra, nombreHoja, serial } from './excel';
import { PUNTOS_PARTIDA, SECCIONES_PLANTILLA } from './plantillas';
import type { Contenido, Forma, Valores } from './tipos';

const HOY = '2026-11-27', FECHA = 'Puerto Montt, 27 de Noviembre 2026';
const crudo = () => JSON.parse(JSON.stringify(createRequire(import.meta.url)('../../../docs/ui-mock/rpc.js').handle('pd_admin_stats_datos', {})));
const d = prep(crudo()), vacios = prep({ ...crudo(), partes: [], guardias: [] });
const libs = { jsPDF, autoTable: (at as unknown as { default?: unknown }).default ?? at } as unknown as Libs;
const conPersonas = (id: string, forma?: Forma, op: Valores = {}): BloqueDato => { const e = estadistica(id)!; return bloqueDe(e, 'b1', { ...(e.opciones.some((o) => o.tipo === 'personas') ? { personas: ['225', '226'] } : {}), ...op }, forma); };
const def = (...b: BloqueDato[]): DefInforme => { const r = defVacia({ k: 'anio' }); b.forEach((x) => r.bloques.push({ ...x, id: nuevoId(r.bloques) })); return r; };
const cont = (b: BloqueDato, datos: DatosStats = d, x: DefInforme = defVacia({ k: 'anio' })) => contenidoDe(x, b, datos, HOY);
const todas = () => def(...CATALOGO.map((e) => conPersonas(e.id, e.formas.includes('ambos') ? 'ambos' : undefined)));
const texto = (c: Contenido): string => JSON.stringify(c);
const F = filtrar(d, { ...FILTROS_INICIALES, rapido: 'y2026', desde: '2026-01-01', hasta: '2026-12-31' });
const ctx = { datos: d, f: hastaHoy(d, { ...FILTROS_INICIALES, desde: '2026-01-01', hasta: '2026-12-31' }, HOY), hoy: HOY };

describe('catálogo', () => {
  it('cubre cada sección del índice, con identificadores únicos', () => {
    const vistas = INDICE.flatMap((g) => g.vistas.map((v) => v.id));
    expect(new Set(CATALOGO.map((e) => e.vista))).toEqual(new Set(vistas));
    expect(new Set(CATALOGO.map((e) => e.id)).size).toBe(CATALOGO.length);
  });
  it.each(CATALOGO.map((e) => [e.id]))('%s: tiene contenido en todas sus formas y no inventa nada sin datos', (id) => {
    const e = estadistica(id)!;
    for (const forma of e.formas) {
      const c = cont(conPersonas(id, forma)), l = c.grupos ? c.grupos.map((g) => g.c) : [c];
      expect(c.vacio === undefined || c.vacio.length > 0).toBe(true);
      l.filter((x) => !x.vacio).forEach((x) => {
        if (forma === 'grafico' || forma === 'ambos') { expect(x.grafico, forma).toBeTruthy(); expect(dibujar(x.grafico!, 460, (s, t) => s.length * t * 0.5).length).toBeGreaterThan(0); }
        if (forma === 'tabla') expect(x.tabla || x.cifras).toBeTruthy();
        if (forma === 'cifras') expect(x.cifras!.length).toBeGreaterThan(0);
        x.tabla?.filas.forEach((f) => expect(Object.keys(f).filter((k) => typeof f[k] === 'number' && !Number.isFinite(f[k]))).toEqual([]));
      });
      const v = cont(conPersonas(id, forma), vacios);
      // Sin registros, «Personas sin ninguna asistencia» sí tiene contenido: son todas.
      expect(id === 'asistencia.sin' ? v.tabla : v.vacio ?? v.grupos?.every((g) => g.c.vacio)).toBeTruthy();
      expect(texto(v)).not.toMatch(/NaN|undefined|Infinity/); expect(texto(c)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
  it.each(CATALOGO.flatMap((e) => e.opciones.flatMap((o) => (o.tipo === 'lista' ? o.ops.map((x) => [e.id, o.k, x[0]]) : []))))('%s con %s = «%s» no falla', (id, k, v) => {
    expect(texto(cont(conPersonas(id, undefined, { [k]: v })))).not.toMatch(/NaN|undefined|No se pudo calcular/);
  });
});

describe('mismos números que la pantalla', () => {
  const kpi = (l: ReturnType<typeof sResumen>, t: string) => l.flatMap((b) => (b.tipo === 'kpis' ? (b as unknown as { items: Kpi[] }).items : [])).find((k) => k.etiqueta === t)!.texto;
  const cifra = (id: string, t: string) => cont(conPersonas(id)).cifras!.find((c) => c.t === t)!.txt;
  it('cifras', () => {
    expect(cifra('resumen.cifras', 'Partes de emergencia')).toBe(kpi(sResumen(F, ctx), 'Partes de emergencia'));
    expect(cifra('resumen.cifras', 'Asistencias (persona-parte)')).toBe(kpi(sResumen(F, ctx), 'Asistencias (persona-parte)'));
    expect(cifra('guardias.cifras', 'Guardias registradas')).toBe(kpi(sGuardias(F, ctx), 'Guardias registradas'));
    expect(cont(conPersonas('horas.cifras')).cifras![0].n).toBe(resumenHoras(F.partes).total);
    const m = cont(conPersonas('maquinas.comparacion')).tabla!;
    expect(nf(m.total!.n as number)).toBe(kpi(sMaquinas(F, ctx), 'Total de salidas'));
  });
  it('ranking con empates y corte', () => {
    const t = cont(conPersonas('top.ranking', 'tabla', { cuantos: '5' })).tabla!, b = personasTabla(F, d, null).map((x) => x.partes).sort((x, y) => y - x);
    expect(t.filas.map((f) => f.partes)).toEqual(b.slice(0, 5));
    expect(t.filas[0]._p).toBe(1); expect(t.cols[0]).toMatchObject({ k: '_p', t: 'N°' });
  });
  it('el filtro y el período propios solo afectan a esa estadística, y se escriben', () => {
    const x = def(conPersonas('resumen.cifras'), { ...conPersonas('resumen.cifras'), periodo: { k: 'mes-anterior' }, filtros: { maq: 'B-2' } }), i = prepararInforme(x, d, HOY, FECHA);
    const [a, b] = i.secciones.map((s) => (s.tipo === 'dato' ? s : null)!);
    expect(a.aparte).toBe(''); expect(b.aparte).toBe('Período propio: 01-10-2026 al 31-10-2026 · Máquina B-2');
    expect(b.c.cifras![0].n).toBe(F.partes.filter((p) => p.f.startsWith('2026-10') && p.mq.includes('B-2')).length);
    expect(a.c.cifras![0].n).toBe(F.partes.length);
  });
});

describe('período', () => {
  it('el mes anterior cruza el año y respeta el largo del mes', () => {
    expect(fechasPeriodo({ k: 'mes-anterior' }, '2027-01-15')).toMatchObject({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(fechasPeriodo({ k: 'mes-anterior' }, '2026-03-31')).toMatchObject({ desde: '2026-02-01', hasta: '2026-02-28' });
    expect(fechasPeriodo({ k: 'mes-anterior' }, '2028-03-01')).toMatchObject({ desde: '2028-02-01', hasta: '2028-02-29' });
    expect(fechasPeriodo({ k: 'mes' }, '2026-02-28').desde).toBe('2026-02-01');
    expect(fechasPeriodo({ k: 'anio-anterior' }, '2027-01-01')).toMatchObject({ desde: '2026-01-01', hasta: '2026-12-31' });
  });
  it('los atajos se mueven con la fecha y las fechas a mano no', () => {
    expect(fechasPeriodo({ k: 'anio' }, '2027-06-01').desde).toBe('2027-01-01'); expect(fechasPeriodo({ k: 'y2025' }, '2027-06-01').desde).toBe('2025-01-01');
    const fijo = { k: 'fijo', desde: '2026-03-05', hasta: '2026-04-06' }; expect(fechasPeriodo(fijo, '2027-06-01')).toMatchObject({ desde: '2026-03-05', hasta: '2026-04-06' });
  });
  it('parte del período y filtros de la pantalla', () => {
    expect(periodoDe({ rapido: 'y2026', desde: '2026-01-01', hasta: '2026-12-31' }, HOY)).toEqual({ k: 'anio' });
    expect(periodoDe({ rapido: '', desde: '2026-02-01', hasta: '' }, HOY)).toEqual({ k: 'fijo', desde: '2026-02-01', hasta: '' });
    expect(filtrosDe({ ...FILTROS_INICIALES, acto: '10-0-1', rentado: true })).toMatchObject({ acto: 'a:10-0-1', rentado: true });
  });
});

describe('definición guardada', () => {
  it('ida y vuelta sin cambios ni avisos', () => {
    const x = todas(); x.bloques.push({ id: 'b99', tipo: 'texto', titulo: 'Nota', texto: 'Hola' });
    const l = leerDefinicion(JSON.parse(JSON.stringify(paraPlantilla(x))), d)!;
    expect(l.avisos).toEqual([]); expect(l.def.bloques.map(({ id, ...b }) => (void id, b))).toEqual(x.bloques.map(({ id, ...b }) => (void id, b)));
  });
  it('omite lo que ya no existe, avisa y conserva el resto', () => {
    const l = leerDefinicion({ version: 1, titulo: 'X', periodo: { k: 'raro' }, filtros: { maq: 'Z-9' }, bloques: [
      { tipo: 'dato', dato: 'no.existe' }, null, { tipo: 'dato', dato: 'persona.cifras', op: { personas: ['225', 'zz9'] } },
      { tipo: 'dato', dato: 'top.ranking', forma: 'holograma', op: { cuantos: '7', cols: ['inventada'] }, periodo: { k: 'x' } }, { tipo: 'texto', texto: 5 }] }, d)!;
    expect(l.def.bloques.map((b) => (b.tipo === 'dato' ? b.dato : 'texto'))).toEqual(['persona.cifras', 'top.ranking', 'texto']);
    expect((l.def.bloques[0] as BloqueDato).op.personas).toEqual(['225']); expect(l.def.filtros.maq).toBe(''); expect(l.def.periodo).toEqual({ k: 'anio' });
    expect(l.avisos.join(' ')).toMatch(/período guardado no es válido.*2 estadísticas que ya no existen.*clave zz9.*opciones iniciales/);
    expect(() => prepararInforme(l.def, d, HOY, FECHA)).not.toThrow();
  });
  it('rechaza lo que no es una definición y tolera una versión más nueva', () => {
    [null, 5, 'x', [], {}, { bloques: 'no' }].forEach((x) => expect(leerDefinicion(x, d)).toBeNull());
    expect(leerDefinicion({ version: 9, periodo: { k: 'mes' }, bloques: [] }, d)!.avisos[0]).toMatch(/versión más nueva/);
  });
  it('los puntos de partida son válidos y se pueden repetir', () => PUNTOS_PARTIDA.forEach((p) => {
    const l = leerDefinicion(JSON.parse(JSON.stringify(p.crear(null, p.pide ? ['225', '226'] : []))), d)!; expect(l.avisos).toEqual([]);
    prepararInforme(l.def, d, HOY, FECHA).secciones.forEach((s) => s.tipo === 'dato' && expect(s.c.vacio ?? '').not.toMatch(/No se pudo|Falta/));
  }));
  it('las plantillas parten con el período que se elija, y cada sección tiene varias', () => {
    const p = { k: 'fijo', desde: '2026-03-01', hasta: '2026-03-31' };
    PUNTOS_PARTIDA.forEach((x) => { expect(x.crear(p).periodo).toEqual(p); expect(x.crear().periodo).toEqual(x.periodo); });
    SECCIONES_PLANTILLA.forEach((s) => expect(PUNTOS_PARTIDA.filter((x) => x.seccion === s.id).length).toBeGreaterThan(2));
    expect(new Set(PUNTOS_PARTIDA.map((x) => x.id)).size).toBe(PUNTOS_PARTIDA.length); expect(textoPeriodo(p)).toBe('Marzo 2026');
  });
  it('«un año antes» sigue al período del informe y, si está en curso, llega hasta el mismo día', () => {
    const x = def({ ...conPersonas('resumen.cifras'), periodo: { k: 'previo' } }), de = (k: DefInforme['periodo']) => (prepararInforme({ ...x, periodo: k }, d, HOY, FECHA).secciones[0] as { aparte: string }).aparte;
    expect(de({ k: 'fijo', desde: '2026-03-01', hasta: '2026-03-31' })).toBe('Período propio: 01-03-2025 al 31-03-2025');
    expect(de({ k: 'anio' })).toBe(`Período propio: 01-01-2025 al ${HOY.slice(8)}-${HOY.slice(5, 7)}-2025`);
    expect(leerDefinicion(JSON.parse(JSON.stringify(x)), d)!.def.bloques[0]).toMatchObject({ periodo: { k: 'previo' } });
  });
  it('el resumen de un bloque dice lo que falta', () => expect(resumenBloque(bloqueDe(estadistica('persona.cifras')!, 'b1'), d)).toMatch(/Falta elegir personas/));
});

describe('PDF', () => {
  it('dibuja todas las estadísticas, con y sin datos, y ubica cada bloque', () => {
    const r = pdfPersonalizado(libs, prepararInforme(todas(), d, HOY, FECHA));
    expect(Object.keys(r.paginas)).toHaveLength(CATALOGO.length); expect(r.doc.getNumberOfPages()).toBeGreaterThan(20);
    const p = Object.values(r.paginas); expect(p).toEqual([...p].sort((a, b) => a - b));
    expect(() => pdfPersonalizado(libs, prepararInforme(todas(), vacios, HOY, FECHA))).not.toThrow();
  }, 30_000);
  it('quita lo que la letra del PDF no puede escribir', () => expect(soloLatino('Ñandú “ok” 🚒.')).toBe('Ñandú “ok”.'));
});

describe('Excel', () => {
  const hoja = async (x: DefInforme, n: number) => (await JSZip.loadAsync(await empaquetarXlsx(prepararInforme(x, d, HOY, FECHA)).generateAsync({ type: 'uint8array' }))).file(`xl/worksheets/sheet${n}.xml`)!.async('string');
  it('nombres de hoja válidos y únicos', () => {
    const u = new Set<string>(), l = ['Horas: a/b [c]*?', 'Horas: a/b [c]*?', 'x'.repeat(50), 'x'.repeat(50), "'"].map((t) => nombreHoja(t, u));
    expect(new Set(l.map((x) => x.toLowerCase())).size).toBe(l.length); l.forEach((x) => { expect(x.length).toBeGreaterThan(0); expect(x.length).toBeLessThanOrEqual(31); expect(x).not.toMatch(/[[\]:*?/\\]|^'|'$/); });
  });
  it('fechas y columnas', () => { expect(serial('2026-01-01')).toBe(46023); expect(serial('nada')).toBeNull(); expect([0, 25, 26, 701, 702].map(letra)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']); });
  it('números como números, y ningún texto se vuelve fórmula', async () => {
    const c = crudo(); c.partes.find((p: { f: string }) => p.f > '2026').d = '=HYPERLINK("http://x","y")'; const dd = prep(c), x = def(conPersonas('llamados.lista'), conPersonas('horas.personas'));
    x.titulo = '=1+1 <&>';
    const z = await JSZip.loadAsync(await empaquetarXlsx(prepararInforme(x, dd, HOY, FECHA)).generateAsync({ type: 'uint8array' }));
    const xml = (await Promise.all(Object.keys(z.files).filter((f) => f.endsWith('.xml')).map((f) => z.file(f)!.async('string')))).join('\n');
    expect(xml).not.toMatch(/<f[ >]/); expect(xml).toContain('=HYPERLINK(&quot;http'); expect(xml).toContain('=1+1 &lt;&amp;&gt;');
    expect(await hoja(x, 3)).toMatch(/<c r="D6"[^>]*><v>\d+<\/v>/);
  });
  it('una hoja por estadística, más la inicial', async () => { const z = empaquetarXlsx(prepararInforme(def(conPersonas('top.ranking'), conPersonas('top.ranking')), d, HOY, FECHA)); expect(Object.keys(z.files).filter((f) => /worksheets\/sheet\d+\.xml$/.test(f))).toHaveLength(3); });
});
