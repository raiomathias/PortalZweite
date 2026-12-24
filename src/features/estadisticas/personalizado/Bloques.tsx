import { useEffect, useId, useRef } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Copy, Plus, X } from 'lucide-react';
import { Button, Field, IconButton, Input, Segmented, Select, Textarea, TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';
import { estadistica } from '@/lib/informe/catalogo';
import { MAX_TEXTO, MAX_TITULO, resumenBloque, tituloAuto, type BloqueDato, type BloqueTexto } from '@/lib/informe/definicion';
import { lista } from '@/lib/informe/piezas';
import type { Forma } from '@/lib/informe/tipos';
import { useEstadisticas } from '../contexto';
import { CampoFiltro, CampoOpcion, CampoPeriodo, FilaSwitch, Plegable } from './Campos';
import { nombreBloque, type InformeEnCurso } from './estado';

const FORMAS: Record<Forma, string> = { cifras: 'Cifras', grafico: 'Gráfico', tabla: 'Tabla', ambos: 'Ambos' };
const I = { size: 17, strokeWidth: TRAZO, 'aria-hidden': true };

function EditorDato({ b, i }: { b: BloqueDato; i: InformeEnCurso }) {
  const e = estadistica(b.dato), id = useId(); if (!e) return null;
  const cambia = (c: Partial<BloqueDato>) => i.editar(b.id, c);
  const ve = { grafico: b.forma === 'grafico' || b.forma === 'ambos', tabla: b.forma === 'tabla' || b.forma === 'ambos' };
  const ops = e.opciones.filter((o) => (!o.solo || ve[o.solo]) && !(o.k === 'cuantos' && lista(b.op.partes).length));
  const cortas = ops.filter((o) => o.tipo === 'lista'), largas = ops.filter((o) => o.tipo !== 'lista'), propios = Object.keys(b.filtros).length;
  const op = (o: (typeof ops)[number]) => <CampoOpcion key={o.k} o={o} valor={b.op[o.k]} onCambio={(v) => cambia({ op: { ...b.op, [o.k]: v } })} />;
  return (
    <>
      {e.formas.length > 1 && <Segmented etiqueta="Mostrar como" valor={b.forma} onCambio={(forma) => cambia({ forma })} opciones={e.formas.map((x) => ({ valor: x, texto: FORMAS[x] }))} className="max-lg:[&>button]:h-11" />}
      {largas.filter((o) => o.tipo === 'personas' || o.tipo === 'partes').map(op)}
      <div className="grid gap-3 max-lg:@[430px]:grid-cols-2 lg:@[300px]:grid-cols-2">
        {cortas.map(op)}
        <div className={cn(b.periodo?.k === 'fijo' && 'col-span-full')}><CampoPeriodo heredar valor={b.periodo ?? null} onCambio={(p) => cambia({ periodo: p ?? undefined })} /></div>
      </div>
      {largas.filter((o) => o.tipo === 'si').map(op)}
      {largas.filter((o) => o.tipo === 'varios').map(op)}
      <div>
        {e.filtros.length > 0 && (
          <Plegable titulo="Filtrar solo esta estadística" detalle={propios ? `${propios} ${propios === 1 ? 'filtro' : 'filtros'}` : undefined}>
            <div className="grid gap-3 @[430px]:grid-cols-2">
              {e.filtros.map((k) => <CampoFiltro key={k} k={k} heredar valor={b.filtros[k] ?? null} onCambio={(v) => { const f = { ...b.filtros }; if (v == null) delete f[k]; else f[k] = v; cambia({ filtros: f }); }} />)}
            </div>
          </Plegable>
        )}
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
      <Field etiqueta="Texto" htmlFor={id + 't'}><Textarea id={id + 't'} rows={6} value={b.texto} maxLength={MAX_TEXTO} onChange={(x) => cambia({ texto: x.target.value })} /></Field>
      <FilaSwitch texto="Empezar en una página nueva" activo={!!b.pagina} onCambio={(v) => cambia({ pagina: v || undefined })} />
    </>
  );
}

/** Contenido del informe en orden: se lee sin abrir nada y cada elemento se edita en su lugar. */
export function Bloques({ i }: { i: InformeEnCurso }) {
  const { datos } = useEstadisticas(), id = useId(), l = i.def.bloques, caja = useRef<HTMLDivElement>(null);
  // Tras quitar, el foco pasa a «Deshacer» en vez de perderse.
  useEffect(() => { if (i.quitado) caja.current?.querySelector<HTMLElement>('[data-deshacer]')?.focus({ preventScroll: true }); }, [i.quitado]);
  let n = 0;
  const aviso = i.quitado && (
    <li key="quitado" className="flex min-h-11 items-center gap-2 border-t border-linea/70 bg-surf2 px-3 text-[13px] text-tinta2"><span className="min-w-0 flex-1 truncate">Quitaste «{nombreBloque(i.quitado.b)}».</span><Button data-deshacer variante="fantasma" tam="sm" className="max-lg:h-11" onClick={i.deshacer}>Deshacer</Button></li>
  );
  return (
    <div ref={caja}>
      <ol aria-label="Contenido del informe">
        {l.flatMap((b, k) => {
          const abierto = i.abierto === b.id, nom = nombreBloque(b), num = b.tipo === 'dato' ? ++n : null, res = b.tipo === 'dato' ? resumenBloque(b, datos) : b.texto.trim() || 'Sin texto: no aparecerá en el informe';
          const falta = b.tipo === 'dato' ? /^Falta|· Falta/.test(res) : !b.titulo.trim() && !b.texto.trim();
          return [i.quitado?.pos === k ? aviso : null, (
            <li key={b.id} className={cn('border-t border-linea/70', abierto && 'bg-surf2/40')}>
              <div className="flex items-start">
                <button type="button" aria-expanded={abierto} aria-controls={id + b.id} onClick={() => i.setAbierto(abierto ? null : b.id)} className="flex min-h-[52px] min-w-0 flex-1 items-start gap-2 py-2.5 pl-1 text-left hover:text-pri">
                  <span className="w-6 shrink-0 text-right text-[13px] leading-[20px] font-semibold text-tinta3 tabular-nums">{num ? num + '.' : ''}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] leading-[20px] font-semibold">{nom}</span>
                    <span className={cn('line-clamp-2 text-[12.5px] leading-snug', falta ? 'font-medium text-aviso' : 'text-tinta2')}>{res}</span>
                  </span>
                  <ChevronDown {...I} className={cn('mt-0.5 shrink-0 text-tinta3 transition-transform', abierto && 'rotate-180')} />
                </button>
                <div className="flex shrink-0 pt-1">
                  <IconButton etiqueta={`Subir ${nom}`} className="max-lg:w-9 lg:size-9" disabled={!k} onClick={() => i.mover(b.id, k - 1)}><ArrowUp {...I} /></IconButton>
                  <IconButton etiqueta={`Bajar ${nom}`} className="max-lg:w-9 lg:size-9" disabled={k === l.length - 1} onClick={() => i.mover(b.id, k + 1)}><ArrowDown {...I} /></IconButton>
                  <IconButton etiqueta={`Quitar ${nom}`} className="lg:size-9" onClick={() => i.quitar(b.id)}><X {...I} /></IconButton>
                </div>
              </div>
              {abierto && (
                <div id={id + b.id} role="group" aria-label={`Opciones de ${nom}`} className="@container flex flex-col gap-3.5 px-3 pb-3 sm:pl-9">
                  {b.tipo === 'dato' ? <EditorDato b={b} i={i} /> : <EditorTexto b={b} i={i} />}
                  <div className="flex flex-wrap items-center gap-2 border-t border-linea/70 pt-3">
                    <label className="flex items-center gap-2 text-[13px] text-tinta2">Posición
                      <Select aria-label={`Posición de ${nom}`} value={k} onChange={(e) => i.mover(b.id, +e.target.value)} className="h-11! w-auto! text-[13px] lg:h-9!">{l.map((_, j) => <option key={j} value={j}>{j + 1}</option>)}</Select>
                    </label>
                    <Button variante="fantasma" tam="sm" className="max-lg:h-11" icono={<Copy size={15} strokeWidth={TRAZO} />} disabled={i.lleno} onClick={() => i.duplicar(b.id)}>Duplicar</Button>
                    <Button variante="fantasma" tam="sm" className="max-lg:h-11" icono={<Plus size={15} strokeWidth={TRAZO} />} disabled={i.lleno} onClick={() => i.agregarTexto(k + 1)}>Texto debajo</Button>
                  </div>
                </div>
              )}
            </li>
          )];
        })}
        {i.quitado && i.quitado.pos >= l.length && aviso}
      </ol>
    </div>
  );
}
