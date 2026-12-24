import { useId } from 'react';
import { ArrowDown, ArrowUp, Copy, Trash2 } from 'lucide-react';
import { Button, Field, IconButton, Input, Segmented, Textarea, TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';
import { estadistica } from '@/lib/informe/catalogo';
import { esRelativo, MAX_TEXTO, MAX_TITULO, textoFiltros, tituloAuto, type BloqueDato, type BloqueInforme, type BloqueTexto } from '@/lib/informe/definicion';
import { lista } from '@/lib/informe/piezas';
import type { Forma } from '@/lib/informe/tipos';
import { fechaHoyTexto } from '@/lib/pdf/informe';
import { useEstadisticas } from '../contexto';
import { CampoFirmas } from '../piezas';
import { CampoFiltro, CampoOpcion, CampoPeriodo, CLAVES_FILTRO, FilaSwitch, leerFiltro, Plegable, ponerFiltro } from './Campos';
import { nombreBloque, type InformeEnCurso } from './estado';

const FORMAS: Record<Forma, string> = { cifras: 'Cifras', grafico: 'Gráfico', tabla: 'Tabla', ambos: 'Ambos' };
const I = { size: 16, strokeWidth: TRAZO, 'aria-hidden': true };

/** Lo que vale para todo el informe. */
export function PanelInforme({ i }: { i: InformeEnCurso }) {
  const { datos } = useEstadisticas(), id = useId(), { def } = i, filtros = textoFiltros(def.filtros);
  return (
    <div className="@container flex flex-col gap-3.5">
      <Field etiqueta="Título del informe" htmlFor={id}><Input id={id} value={def.titulo} maxLength={MAX_TITULO} placeholder="Informe de Estadísticas" onChange={(e) => i.cambiar({ titulo: e.target.value })} /></Field>
      <CampoPeriodo etiqueta="Período" valor={def.periodo} onCambio={(p) => p && i.cambiar({ periodo: p })} ayuda={esRelativo(def.periodo) ? 'En una plantilla, se actualiza solo cada vez.' : undefined} />
      <div className="border-b border-linea/70">
        <Plegable titulo="Filtros" detalle={filtros.join(' · ') || 'Solo partes reales'}>
          <div className="grid gap-3 @[430px]:grid-cols-2">{CLAVES_FILTRO.filter((k) => k !== 'rentado' || datos.rentados.size > 0).map((k) => <CampoFiltro key={k} k={k} valor={leerFiltro(def.filtros, k)} onCambio={(v) => i.cambiar({ filtros: ponerFiltro(def.filtros, k, v) })} />)}</div>
        </Plegable>
        <Plegable titulo="Fecha y firmas" detalle={def.firmas.filter((x) => x.trim()).join(', ') || 'Sin firmas'}>
          <Field etiqueta="Fecha que aparece en el informe" htmlFor={id + 'f'} opcional ayuda="Vacía: la fecha en que se genera."><Input id={id + 'f'} value={def.fecha} maxLength={80} placeholder={fechaHoyTexto()} onChange={(e) => i.cambiar({ fecha: e.target.value })} /></Field>
          <CampoFirmas valor={def.firmas} onCambio={(firmas) => i.cambiar({ firmas })} />
        </Plegable>
      </div>
    </div>
  );
}

/** Índice del informe: para ir a una sección o cambiar el orden sin recorrer la hoja. */
export function Indice({ i, onIr }: { i: InformeEnCurso; onIr: (id: string) => void }) {
  const l = i.def.bloques; let n = 0;
  if (!l.length) return null;
  return (
    <section>
      <h3 className="mb-1 text-[13px] font-semibold text-tinta2">Orden de las secciones</h3>
      <ol aria-label="Orden de las secciones">
        {l.map((b, k) => {
          const nom = nombreBloque(b);
          return (
            <li key={b.id} className="flex items-center border-t border-linea/70 first:border-t-0">
              <button type="button" onClick={() => onIr(b.id)} aria-label={`Ir a ${nom}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1 text-left text-[13.5px] leading-tight hover:text-pri lg:min-h-10"><span className="w-5 shrink-0 text-right text-tinta3 tabular-nums">{b.tipo === 'dato' ? ++n : ''}</span><span className="min-w-0 flex-1">{nom}</span></button>
              <IconButton etiqueta={`Subir ${nom}`} className="lg:size-9" disabled={!k} onClick={() => i.mover(b.id, k - 1)}><ArrowUp {...I} /></IconButton>
              <IconButton etiqueta={`Bajar ${nom}`} className="lg:size-9" disabled={k === l.length - 1} onClick={() => i.mover(b.id, k + 1)}><ArrowDown {...I} /></IconButton>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function EditorDato({ b, i }: { b: BloqueDato; i: InformeEnCurso }) {
  const e = estadistica(b.dato), id = useId(); if (!e) return null;
  const cambia = (c: Partial<BloqueDato>) => i.editar(b.id, c);
  const ve = { grafico: b.forma === 'grafico' || b.forma === 'ambos', tabla: b.forma === 'tabla' || b.forma === 'ambos' };
  const ops = e.opciones.filter((o) => (!o.solo || ve[o.solo]) && !(o.k === 'cuantos' && lista(b.op.partes).length));
  const de = (...t: string[]) => ops.filter((o) => t.includes(o.tipo)).map((o) => <CampoOpcion key={o.k} o={o} valor={b.op[o.k]} onCambio={(v) => cambia({ op: { ...b.op, [o.k]: v } })} />);
  const propios = Object.keys(b.filtros).length + (b.periodo ? 1 : 0), columnas = de('varios');
  return (
    <>
      {e.formas.length > 1 && <Segmented etiqueta="Mostrar como" valor={b.forma} onCambio={(forma) => cambia({ forma })} opciones={e.formas.map((x) => ({ valor: x, texto: FORMAS[x] }))} className="max-lg:[&>button]:h-11" />}
      {de('personas', 'partes')}{de('lista')}{de('si')}
      <div className="border-b border-linea/70">
        {columnas.length > 0 && <Plegable titulo="Qué datos mostrar">{columnas}</Plegable>}
        <Plegable titulo="Otro período o filtros" detalle={propios ? `${propios} ${propios === 1 ? 'cambio' : 'cambios'}` : 'Los del informe'}>
          <CampoPeriodo heredar valor={b.periodo ?? null} onCambio={(p) => cambia({ periodo: p ?? undefined })} />
          {e.filtros.map((k) => <CampoFiltro key={k} k={k} heredar valor={b.filtros[k] ?? null} onCambio={(v) => { const f = { ...b.filtros }; if (v == null) delete f[k]; else f[k] = v; cambia({ filtros: f }); }} />)}
        </Plegable>
        <Plegable titulo="Título y página" detalle={b.titulo.trim() ? 'Título propio' : b.pagina ? 'En página nueva' : undefined}>
          <Field etiqueta="Título en el informe" htmlFor={id} opcional><Input id={id} value={b.titulo} maxLength={MAX_TITULO} placeholder={tituloAuto(b)} onChange={(x) => cambia({ titulo: x.target.value })} /></Field>
          <FilaSwitch texto="Empezar en una página nueva" activo={!!b.pagina} onCambio={(v) => cambia({ pagina: v || undefined })} />
        </Plegable>
      </div>
    </>
  );
}
function EditorTexto({ b, i }: { b: BloqueTexto; i: InformeEnCurso }) {
  const id = useId(), cambia = (c: Partial<BloqueTexto>) => i.editar(b.id, c);
  return (
    <>
      <Field etiqueta="Título" htmlFor={id} opcional><Input id={id} value={b.titulo} maxLength={MAX_TITULO} onChange={(x) => cambia({ titulo: x.target.value })} /></Field>
      <Field etiqueta="Texto" htmlFor={id + 't'}><Textarea id={id + 't'} rows={8} value={b.texto} maxLength={MAX_TEXTO} onChange={(x) => cambia({ texto: x.target.value })} /></Field>
      <FilaSwitch texto="Empezar en una página nueva" activo={!!b.pagina} onCambio={(v) => cambia({ pagina: v || undefined })} />
    </>
  );
}
/** Opciones de la sección elegida en la hoja. */
export function PanelSeccion({ b, i }: { b: BloqueInforme; i: InformeEnCurso }) {
  const k = i.def.bloques.findIndex((x) => x.id === b.id), nom = nombreBloque(b), c = 'max-lg:h-11 px-2!';
  return (
    <div role="group" aria-label={`Opciones de ${nom}`} className="@container flex flex-col gap-3.5">
      {b.tipo === 'dato' ? <EditorDato b={b} i={i} /> : <EditorTexto b={b} i={i} />}
      <div className="grid grid-cols-2 gap-2">
        <Button variante="secundario" tam="sm" className={c} disabled={!k} icono={<ArrowUp {...I} />} onClick={() => i.mover(b.id, k - 1)}>Subir</Button>
        <Button variante="secundario" tam="sm" className={c} disabled={k === i.def.bloques.length - 1} icono={<ArrowDown {...I} />} onClick={() => i.mover(b.id, k + 1)}>Bajar</Button>
        <Button variante="secundario" tam="sm" className={c} disabled={i.lleno} icono={<Copy {...I} />} onClick={() => i.duplicar(b.id)}>Duplicar</Button>
        <Button variante="secundario" tam="sm" className={cn(c, 'text-peligro!')} icono={<Trash2 {...I} />} onClick={() => i.quitar(b.id)}>Quitar</Button>
      </div>
    </div>
  );
}
