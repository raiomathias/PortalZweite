import { Link } from 'react-router-dom';
import type { Guardia, IntegranteGuardia } from '@/api/types';
import { useDirectorio, useSesion } from '@/auth/sesion';
import { Avatar, Badge, Kv } from '@/components/ui';
import { fFecha, fFechaLarga } from '@/lib/fechas';
import { horarioDe } from '@/lib/guardiaHorario';
import { ETIQUETA_ESTADO, leerIntegrante } from '@/lib/guardiaEstado';

const orden = (i: IntegranteGuardia) => (i.es_jefe ? 0 : i.es_conductor ? 1 : 2);

/** Ficha de solo lectura de una guardia: datos, integrantes con su estado y emergencias asociadas. */
export function DetalleGuardia({ g }: { g: Guardia }) {
  const { fotoDe } = useDirectorio();
  const { esAdminSistema } = useSesion();
  const integrantes = (g.integrantes || []).slice().sort((a, b) => orden(a) - orden(b) || a.nombre.localeCompare(b.nombre, 'es'));
  const h = horarioDe(g);
  return (
    <>
      <Kv filas={[
        ['Fecha', /^\d{4}-\d{2}-\d{2}/.test(g.fecha) ? fFechaLarga(g.fecha.slice(0, 10)) : fFecha(g.fecha)], ['Tipo', g.tipo], ['Horario', `${h.ingreso} a ${h.egreso}${g.hora_ingreso || g.hora_egreso ? ' (especial)' : ' (habitual)'}`], ['Versión', `v${g.version}`], ['Creada por', g.creado_por || '—'],
        ['Observaciones', g.observaciones || 'Sin observaciones'],
      ]} />
      <div className="eyebrow">Integrantes · {integrantes.length}</div>
      {integrantes.length ? (
        <div className="overflow-hidden rounded-[14px] border border-linea">
          {integrantes.map((i) => (
            <div key={i.clave} className="flex items-start gap-2.5 border-b border-linea px-3 py-2.5 last:border-b-0">
              <Avatar nombre={i.nombre} clave={i.clave} foto={i.foto_url ?? fotoDe(i.clave)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <b className="min-w-0">{i.nombre}</b><span className="text-[12.5px] text-tinta2">{i.clave}</span>
                  {i.es_jefe && <Badge tono="pri">Jefe de guardia</Badge>}
                  {i.es_conductor && <Badge tono="pri">Conductor</Badge>}
                  {!i.es_jefe && !i.es_conductor && <Badge>Voluntario</Badge>}
                  <EstadoBadges deTurno={i.de_turno} observacion={i.observacion} />
                </div>
                <div className="mt-0.5 text-[12.5px] text-tinta2">Pieza {i.pieza || '—'} · Cama {i.cama || '—'}</div>
                <DetalleObs deTurno={i.de_turno} observacion={i.observacion} />
              </div>
            </div>
          ))}
        </div>
      ) : <p className="text-tinta2">Esta guardia no tiene integrantes registrados.</p>}
      <div className="eyebrow">Emergencias asociadas · {(g.emergencias || []).length}</div>
      {(g.emergencias || []).length ? (
        <div className="flex flex-wrap gap-1.5">
          {g.emergencias.map((e) => esAdminSistema
            ? <Link key={e.parte_id} to={`/admin/emergencias/${e.parte_id}`} className="inline-flex h-9 items-center rounded-full bg-pri-soft px-3 text-[13px] font-semibold text-pri-ink no-underline hover:underline">{e.codigo}</Link>
            : <span key={e.parte_id} className="inline-flex h-8 items-center rounded-full bg-pri-soft px-3 text-[13px] font-semibold text-pri-ink">{e.codigo}</span>)}
        </div>
      ) : <p className="text-tinta2">Sin emergencias asociadas.</p>}
    </>
  );
}

/** Estado del integrante (presente, apoyo, inasistencia) y atraso, leídos de «de turno» + «observación». */
function EstadoBadges({ deTurno, observacion }: { deTurno: boolean; observacion: string | null }) {
  const e = leerIntegrante(deTurno, observacion);
  return (
    <>
      <Badge tono={e.estado === 'presente' ? 'exito' : e.estado === 'apoyo' ? 'pri' : e.estado === 'justificada' ? 'aviso' : 'peligro'}>{ETIQUETA_ESTADO[e.estado]}</Badge>
      {e.atraso != null && <Badge tono="aviso">Atraso {e.atraso} min</Badge>}
    </>
  );
}
function DetalleObs({ deTurno, observacion }: { deTurno: boolean; observacion: string | null }) {
  const e = leerIntegrante(deTurno, observacion);
  const t = e.motivo ? 'Motivo: ' + e.motivo : e.nota ? 'Observación: ' + e.nota : '';
  return t ? <div className="mt-0.5 text-[13px] [overflow-wrap:anywhere]">{t}</div> : null;
}
