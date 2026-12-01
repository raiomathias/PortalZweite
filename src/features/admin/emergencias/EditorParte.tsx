import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileText, FlaskConical, RefreshCw, Trash2 } from 'lucide-react';
import * as api from '@/api';
import type { FichaParte, Persona } from '@/api/types';
import { useDirectorio } from '@/auth/sesion';
import { Aviso, Badge, Button, ErrorState, FechaInput, Field, HoraInput, Input, Kv, PersonaPicker, Sheet, Skeleton, Switch, Textarea, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { fFecha, fFechaHora } from '@/lib/fechas';
import { BadgePdf, MenuMas, msgError, Seccion } from '../comunes';
import { useAccionesParte } from './acciones';
import { aFormulario, aPayload, validar, type ErroresParte, type ParteForm } from './modelo';
import { SeccionAsistencia } from './SeccionAsistencia';
import { SeccionUnidades } from './SeccionUnidades';
import { VisorPdf } from './VisorPdf';

const I = { size: 18, strokeWidth: TRAZO };
const valorLegible = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const etiquetaCampo = (k: string) => { const s = k.replace(/_/g, ' '); return s[0].toUpperCase() + s.slice(1); };

function Documentos({ ficha }: { ficha: FichaParte }) {
  const p = ficha.parte;
  const enlace = (url: string | null, texto: string) => (url ? <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-pri underline">{texto}</a> : 'Sin archivo');
  const heredados = p.legacy && typeof p.legacy === 'object' ? Object.entries(p.legacy) : [];
  return (
    <Seccion titulo="Documentos y trazabilidad">
      <Kv filas={[
        ['Creado en', fFechaHora(p.creado_en)],
        ['Estado del PDF', <BadgePdf key="e" estado={p.pdf_estado} />],
        ['PDF', enlace(p.pdf_url, 'Abrir PDF')],
        ['Presentación', enlace(p.slides_url, 'Abrir presentación')],
        ['Guardias asociadas', (ficha.guardias || []).length ? ficha.guardias.map((g) => `${g.uid} (${fFecha(g.fecha)}, ${g.tipo})`).join(' · ') : 'Sin guardia asociada'],
      ]} />
      {p.pdf_error && <Aviso tono="peligro" titulo="Error al generar el PDF"><span className="[overflow-wrap:anywhere]">{p.pdf_error}</span></Aviso>}
      {heredados.length > 0 && (
        <details className="rounded-[10px] border border-linea px-3 py-2">
          <summary className="min-h-7 cursor-pointer text-[13px] font-semibold text-tinta2">Datos heredados de la planilla anterior ({heredados.length})</summary>
          <Kv className="mt-2" filas={heredados.map(([k, v]) => [etiquetaCampo(k), valorLegible(v)])} />
        </details>
      )}
    </Seccion>
  );
}

function Formulario({ form, set, err }: { form: ParteForm; set: (c: Partial<ParteForm>) => void; err: ErroresParte }) {
  const { dir, porClave } = useDirectorio();
  const mando: Persona | null = form.mando_compania ? porClave.get(form.mando_compania) ?? { clave: form.mando_compania, nombre: form.mando_compania } : null;
  const txt = (k: 'mando_cbpm' | 'tipo_acto' | 'direccion' | 'ciudad' | 'propietario_rut' | 'encargado_rut' | 'contacto' | 'codigo' | 'anio' | 'numero' | 'reportado_por' | 'reportado_por_nombre', etiqueta: string, extra: { opcional?: boolean; num?: boolean } = {}) => (
    <Field etiqueta={etiqueta} htmlFor={`ed-${k}`} error={err[k]} opcional={extra.opcional}>
      <Input id={`ed-${k}`} value={form[k]} invalido={!!err[k]} inputMode={extra.num ? 'numeric' : undefined} className={extra.num ? 'tabular-nums' : undefined} onChange={(e) => set({ [k]: e.target.value })} />
    </Field>
  );
  const hora = (k: 'hora_inicio' | 'hora_termino' | 'hora_cierre', etiqueta: string) => (
    <Field etiqueta={etiqueta} htmlFor={`ed-${k}`} error={err[k]}><HoraInput id={`ed-${k}`} value={form[k]} invalido={!!err[k]} onChange={(v) => set({ [k]: v })} /></Field>
  );
  return (
    <>
      <Seccion titulo="Cuándo y mando">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Field etiqueta="Fecha" htmlFor="ed-fecha" error={err.fecha_inicio}><FechaInput id="ed-fecha" value={form.fecha_inicio} invalido={!!err.fecha_inicio} onChange={(v) => set({ fecha_inicio: v })} /></Field>
          {hora('hora_inicio', 'Hora de inicio (24 h)')}
          {hora('hora_termino', 'Hora de término (24 h)')}
          {hora('hora_cierre', 'Hora de cierre (24 h)')}
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {txt('mando_cbpm', 'Mando CBPM')}
          <PersonaPicker etiqueta="Mando de Compañía" valor={mando} onCambio={(p) => set({ mando_compania: p?.clave ?? '' })} personas={dir.todos} error={err.mando_compania} max={3} />
        </div>
      </Seccion>

      <Seccion titulo="Lugar y acto">
        <div className="grid gap-3 lg:grid-cols-2">
          {txt('tipo_acto', 'Tipo de acto')}
          {txt('direccion', 'Dirección')}
          {txt('ciudad', 'Ciudad')}
          {txt('contacto', 'Contacto', { opcional: true })}
          {txt('propietario_rut', 'Propietario y RUT', { opcional: true })}
          {txt('encargado_rut', 'Encargado y RUT', { opcional: true })}
        </div>
        <Field etiqueta="Antecedentes y observaciones" htmlFor="ed-obs" opcional><Textarea id="ed-obs" value={form.observaciones_antecedentes} onChange={(e) => set({ observaciones_antecedentes: e.target.value })} /></Field>
      </Seccion>

      <Seccion titulo="Material mayor"><SeccionUnidades form={form} set={set} /></Seccion>

      <Seccion titulo="Asistencia" extra={<Badge tono="pri" className="tabular-nums">{form.asistencia.length}</Badge>}><SeccionAsistencia form={form} set={set} /></Seccion>

      <Seccion titulo="Identificación">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {txt('codigo', 'Código')}
          {txt('anio', 'Año', { num: true })}
          {txt('numero', 'Número correlativo', { num: true })}
          {txt('reportado_por', 'Clave de quien reportó')}
          <div className="col-span-2">{txt('reportado_por_nombre', 'Nombre de quien reportó')}</div>
        </div>
        <div className="flex min-h-11 items-center gap-3"><Switch activo={form.es_prueba} onCambio={(v) => set({ es_prueba: v })} etiqueta="Parte de prueba" /><span>Parte de prueba <span className="text-tinta2">(no cuenta en estadísticas ni rankings)</span></span></div>
      </Seccion>
    </>
  );
}

/** Editor completo de un parte (solo Administrador de sistema). Pantalla completa en celular, modal ancho en escritorio. */
export function EditorParte({ id, onCerrar }: { id: number | null; onCerrar: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const acciones = useAccionesParte();
  const q = useQuery({ queryKey: ['admin', 'parte', id], queryFn: () => api.pdAdminObtenerParte(id as number), enabled: id != null, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false });
  const [form, setForm] = useState<ParteForm | null>(null);
  const [err, setErr] = useState<ErroresParte>({});
  const [guardando, setGuardando] = useState(false);
  const [visor, setVisor] = useState(false);
  const inicial = useRef('');
  const cargado = useRef<number | null>(null);
  const cuerpo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (id == null) { cargado.current = null; setForm(null); setErr({}); setVisor(false); return; }
    if (q.data?.parte && cargado.current !== id) {
      const f = aFormulario(q.data);
      cargado.current = id; inicial.current = JSON.stringify(f); setForm(f); setErr({});
    }
  }, [id, q.data]);

  const sucio = useMemo(() => !!form && JSON.stringify(form) !== inicial.current, [form]);
  const set = (c: Partial<ParteForm>) => {
    setForm((f) => (f ? { ...f, ...c } : f));
    setErr((e) => { const k = Object.keys(c).filter((x) => x in e); if (!k.length) return e; const n = { ...e }; k.forEach((x) => delete n[x as keyof ErroresParte]); return n; });
  };
  const cerrar = async () => {
    if (guardando) return;
    if (sucio && !(await confirmar({ titulo: '¿Salir sin guardar?', texto: 'Los cambios que hiciste en este parte se perderán.', accion: 'Salir sin guardar', cancelar: 'Seguir editando', destructivo: true }))) return;
    onCerrar();
  };
  const guardar = async () => {
    if (!form || id == null) return;
    const e = validar(form);
    setErr(e);
    if (Object.keys(e).length) {
      toast.error(Object.keys(e).length === 1 ? Object.values(e)[0] as string : `Revisa ${Object.keys(e).length} campos marcados en rojo.`);
      requestAnimationFrame(() => cuerpo.current?.querySelector('[data-error]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }
    setGuardando(true);
    try {
      await api.pdAdminGuardarParte(id, aPayload(form));
      toast.ok('Parte actualizado correctamente.');
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'emergencias'] }), qc.invalidateQueries({ queryKey: ['ranking'] }), qc.invalidateQueries({ queryKey: ['perfil'] })]);
      onCerrar();
    } catch (ex) { toast.error('No se pudo guardar: ' + msgError(ex)); } finally { setGuardando(false); }
  };

  const ficha = q.data?.parte ? q.data : null;
  const ref = ficha && form ? { id: ficha.parte.id, codigo: ficha.parte.codigo, es_prueba: form.es_prueba } : null;
  const refrescarFicha = () => void qc.invalidateQueries({ queryKey: ['admin', 'parte', id] });

  return (
    <Sheet abierto={id != null} onCerrar={() => void cerrar()} completa ancho="xl"
      titulo={ficha ? `Parte ${ficha.parte.codigo || '#' + ficha.parte.id}` : 'Parte de emergencia'}
      descripcion={ficha ? <>Creado el {fFechaHora(ficha.parte.creado_en)} · reportó {ficha.parte.reportado_por_nombre} ({ficha.parte.reportado_por})</> : undefined}
      pie={ficha && form && ref ? <>
        <MenuMas borde className="flex-none!" acciones={[
          { texto: form.es_prueba ? 'Marcar como real' : 'Marcar como prueba', icono: <FlaskConical {...I} />, onSelect: async () => {
            const v = await acciones.marcarPrueba(ref);
            if (v !== null) { const antes = JSON.parse(inicial.current) as ParteForm; inicial.current = JSON.stringify({ ...antes, es_prueba: v }); set({ es_prueba: v }); }
          } },
          { texto: 'Regenerar PDF y guardar en Drive', icono: <RefreshCw {...I} />, onSelect: async () => { if (await acciones.regenerarPdf(ref)) refrescarFicha(); } },
          { texto: 'Eliminar parte', icono: <Trash2 {...I} />, peligro: true, onSelect: async () => { if (await acciones.eliminar(ref)) onCerrar(); } },
        ]} />
        <Button variante="secundario" icono={<FileText {...I} />} onClick={() => setVisor(true)}>PDF</Button>
        <Button icono={<Check {...I} />} cargando={guardando} disabled={!!acciones.ocupado} onClick={() => void guardar()}>Guardar</Button>
      </> : undefined}>
      {q.isError || (q.isSuccess && !ficha) ? <ErrorState titulo="No se pudo abrir el parte" error={q.error ?? 'No se recibieron los datos del parte.'} onReintentar={() => void q.refetch()} />
        : !ficha || !form ? <div aria-busy className="flex flex-col gap-3"><span className="sr-only">Cargando la ficha…</span><Skeleton className="h-[150px] rounded-[14px]" /><Skeleton className="h-[220px] rounded-[14px]" /><Skeleton className="h-[180px] rounded-[14px]" /></div>
        : (
          <div ref={cuerpo} className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tono={form.es_prueba ? 'aviso' : 'exito'}>{form.es_prueba ? 'Parte de prueba' : 'Parte real'}</Badge>
              <BadgePdf estado={ficha.parte.pdf_estado} />
              {sucio && <Badge tono="pri">Cambios sin guardar</Badge>}
            </div>
            <Formulario form={form} set={set} err={err} />
            <Documentos ficha={ficha} />
            <VisorPdf id={visor ? ficha.parte.id : null} onCerrar={() => setVisor(false)} guardandoDrive={acciones.ocupado === 'pdf'}
              onDrive={async () => { if (await acciones.regenerarPdf(ref!, true)) refrescarFicha(); }} />
          </div>
        )}
    </Sheet>
  );
}
