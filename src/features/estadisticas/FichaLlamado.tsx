import { claveDePersona } from '@/lib/cargos';
import { type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, Lock } from 'lucide-react';
import * as api from '@/api';
import type { FichaParte } from '@/api/types';
import { Badge, Button, ErrorState, Kv, ListaSkeleton, Sheet, TRAZO } from '@/components/ui';
import { fFecha, fFechaHora, fHora } from '@/lib/fechas';
import { CATS, type DatosStats } from '@/lib/estadisticas';
import { TablaSimple } from './graficos';
import { useEstadisticas } from './contexto';

const v = (x: unknown): string => (Array.isArray(x) ? (x.length ? x.join(', ') : '—') : x == null || x === '' ? '—' : String(x));
/** «Nombre (clave)» cuando el dato es una clave conocida; si no, el texto tal cual. */
function persona(d: DatosStats, clave: unknown, nombre?: unknown, fecha?: string, hora?: string | null): string {
  if (clave == null || clave === '') return '—';
  // Con clave de cargo (ej. 42), el nombre de quien lo tenía en la fecha del parte.
  const c = String(clave), n = (nombre && String(nombre)) || d.P[d.cargos?.length ? claveDePersona(d.cargos, c, fecha, hora) : c]?.n;
  return n && n !== c ? `${n} (${c})` : c;
}
const Grupo = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2 rounded-[14px] border border-linea p-3.5"><h3 className="eyebrow">{titulo}</h3>{children}</section>
);

function Contenido({ ficha }: { ficha: FichaParte }) {
  const { datos } = useEstadisticas();
  const p = ficha.parte, U = ficha.unidades || [], A = ficha.asistencia || [];
  return (
    <>
      <Grupo titulo="Identificación y tiempos">
        <Kv filas={[['Código', v(p.codigo)], ['Año / N°', v(p.anio) + ' / ' + v(p.numero)], ['Fecha', fFecha(p.fecha_inicio)], ['Hora inicio', fHora(p.hora_inicio)], ['Hora término', fHora(p.hora_termino)], ['Hora cierre', fHora(p.hora_cierre)], ['Reportado por', persona(datos, p.reportado_por, p.reportado_por_nombre)]]} />
      </Grupo>
      <Grupo titulo="Mando, ubicación y clasificación">
        <Kv filas={[['Tipo de acto', v(p.tipo_acto)], ['Dirección', v(p.direccion)], ['Ciudad', v(p.ciudad)], ['Mando CBPM', v(p.mando_cbpm)], ['Mando de compañía', persona(datos, p.mando_compania, undefined, p.fecha_inicio, p.hora_inicio)], ['Máquinas concurrentes', v(p.maquinas_concurrentes)], ['RUT propietario', v(p.propietario_rut)], ['RUT encargado', v(p.encargado_rut)], ['Contacto', v(p.contacto)]]} />
      </Grupo>
      <Grupo titulo="Antecedentes y recursos">
        <Kv className="[&_dd]:whitespace-pre-wrap" filas={[['Antecedentes y observaciones', v(p.observaciones_antecedentes)], ['Material mayor', v(p.material_mayor)], ['Bomba interna', v(p.bomba_interna)], ['Observaciones material mayor', v(p.observaciones_material_mayor)]]} />
      </Grupo>
      <Grupo titulo="Unidades participantes">
        {U.length ? <TablaSimple cols={['Unidad', 'Conductor', 'KM salida', 'KM regreso', 'Bomba interna', 'Material menor']}
          filas={U.map((u) => [v(u.unidad), persona(datos, u.conductor, undefined, p.fecha_inicio, p.hora_inicio), v(u.km_salida), v(u.km_regreso), u.bomba_interna ? 'Sí' : 'No', v(u.material_menor)])} />
          : <p className="text-[13px] text-tinta2">Sin unidades registradas.</p>}
      </Grupo>
      <Grupo titulo={`Asistencia (${A.length})`}>
        {A.length ? <TablaSimple cols={['Nombre', 'Clave', 'Categoría', 'Asistencia']} filas={A.map((a) => [a.nombre || datos.P[a.clave]?.n || a.clave, v(a.clave), CATS[a.categoria] || a.categoria || '—', a.cuartel ? 'Cubrió cuartel' : 'Al llamado'])} />
          : <p className="text-[13px] text-tinta2">Sin asistencia registrada.</p>}
      </Grupo>
      <Grupo titulo="Registro">
        <Kv filas={[['Creado en', fFechaHora(p.creado_en)]]} />
      </Grupo>
    </>
  );
}

/** Ficha completa de un parte, en solo lectura (`pd_stats_ver_parte`). */
export function FichaLlamado({ id, onCerrar, onPdf }: { id: number | null; onCerrar: () => void; onPdf: (id: number) => void }) {
  const q = useQuery({ queryKey: ['stats-parte', id], queryFn: () => api.pdStatsVerParte(id as number), enabled: id != null });
  const p = q.data?.parte;
  return (
    <Sheet abierto={id != null} onCerrar={onCerrar} ancho="lg" titulo={p ? `Parte ${p.codigo || '#' + p.id}${p.es_prueba ? ' (PRUEBA)' : ''}` : 'Ficha del parte'}
      pie={<><Button variante="secundario" onClick={onCerrar}>Cerrar</Button><Button disabled={id == null} onClick={() => id != null && onPdf(id)} icono={<FileText size={18} strokeWidth={TRAZO} />}>Ver PDF</Button></>}>
      <Badge className="self-start"><Lock size={13} strokeWidth={TRAZO} />Solo lectura</Badge>
      {q.isPending ? <ListaSkeleton filas={4} />
        : q.isError ? <ErrorState titulo="No se pudo abrir el parte" error={q.error} onReintentar={() => void q.refetch()} />
        : !q.data || !q.data.parte ? <ErrorState titulo="No se pudo abrir el parte" error="No se recibieron datos." onReintentar={() => void q.refetch()} />
        : <Contenido ficha={q.data} />}
    </Sheet>
  );
}
