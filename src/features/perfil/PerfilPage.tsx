import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Camera, Flame, Moon, Settings, Sun } from 'lucide-react';
import * as api from '@/api';
import type { FilaRanking, Perfil, Ranking } from '@/api/types';
import { ROL_ADMIN, useDirectorio, useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Field, Input, KPI, Kpis, KpisSkeleton, ListaSkeleton, Segmented, Select, Skeleton, Spinner, TRAZO, usePaginado, useToast } from '@/components/ui';
import { fFecha, hoyISO, nombreMes } from '@/lib/fechas';
import { useCambiarFoto } from './foto';
import { Podio } from './Podio';
import { FilaRank, ListaRank, textoDistancia, textoEmpate } from './Ranking';
import { TarjetaAnual } from './resumen/TarjetaAnual';

type Modo = 'actual' | 'mes' | 'anual';

/** Mismos rangos que la app anterior: «Mes actual» deja que el servidor decida (desde/hasta nulos). */
function rangoDe(modo: Modo, mes: number, anioTxt: string): { desde: string | null; hasta: string | null } {
  const anio = /^\d{4}$/.test(anioTxt) ? Number(anioTxt) : Number(hoyISO().slice(0, 4));
  if (modo === 'anual') return { desde: `${anio}-01-01`, hasta: `${anio}-12-31` };
  if (modo === 'mes') {
    const mm = String(mes).padStart(2, '0');
    const fin = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    return { desde: `${anio}-${mm}-01`, hasta: `${anio}-${mm}-${String(fin).padStart(2, '0')}` };
  }
  return { desde: null, hasta: null };
}

function TarjetaGuardias({ titulo, icono, v, c, j }: { titulo: string; icono: React.ReactNode; v: number; c: number; j: number }) {
  return (
    <Card>
      <div className="flex items-center gap-2 text-tinta2">{icono}<b className="titulo text-[17px] text-tinta">{titulo}</b></div>
      <div className="titulo mt-1 text-[28px] leading-[1.1] tabular-nums">{v + c + j}</div>
      <div className="text-[12.5px] text-tinta2">Jefe {j} · Conductor {c} · Voluntario {v}</div>
    </Card>
  );
}

function PartesConAsistencia({ lista }: { lista: Perfil['partesAsistencia'] }) {
  const { visibles, boton } = usePaginado(lista, 10, lista);
  if (!lista.length) return <p className="rounded-[14px] border border-linea bg-surf px-3.5 py-4 text-tinta2">No tienes partes con asistencia en este período.</p>;
  return (
    <>
      <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
        {visibles.map((e) => (
          <div key={e.codigo} className="flex items-center gap-3 border-b border-linea px-3.5 py-2.5 last:border-b-0">
            <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-pri-soft text-pri-ink"><Flame size={19} strokeWidth={TRAZO} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><b>{e.codigo}</b>{e.enGuardia && <Badge tono="exito">En guardia</Badge>}</div>
              <div className="text-[12.5px] text-tinta2"><span className="tabular-nums">{fFecha(e.fecha)}</span> · {e.tipoActo}</div>
            </div>
          </div>
        ))}
      </div>
      {boton}
    </>
  );
}

function Clasificacion({ r, miClave, fotoDe, onFoto }: { r: Ranking; miClave: string; fotoDe: (p: FilaRanking) => string | null; onFoto?: (clave: string) => void }) {
  const top = r.top ?? [];
  const yo = r.yo;
  const max = top[0]?.total ?? yo?.total ?? 1;
  const esYo = (p: FilaRanking) => p.clave === (yo?.clave ?? miClave);
  const resto = top.slice(3);
  const vecinos = [r.arriba, r.abajo].filter((x): x is FilaRanking => !!x);
  return (
    <>
      {top.length ? <Podio top={top} fotoDe={fotoDe} onFoto={onFoto} />
        : <EmptyState tipo="partes" titulo="Sin asistencias en este período" texto="Todavía no hay asistencias a emergencias registradas en estas fechas." />}
      {resto.length > 0 && (
        <ListaRank>
          {resto.map((p) => <FilaRank key={p.clave} p={p} max={max} yo={esYo(p)} detalle={textoEmpate(p, top)} foto={fotoDe(p)} onFoto={onFoto} />)}
        </ListaRank>
      )}
      {yo && (
        <>
          <div className="eyebrow mt-1">Tu posición</div>
          <ListaRank>
            {r.arriba ? <FilaRank p={r.arriba} max={max} detalle={textoDistancia(r.arriba, yo, 'arriba')} foto={fotoDe(r.arriba)} onFoto={onFoto} />
              : <p className="border-b border-linea px-3.5 py-3 text-[13px] text-tinta2">Nadie tiene más asistencias que tú en este período.</p>}
            <FilaRank p={yo} max={max} yo detalle={textoEmpate(yo, vecinos)} foto={fotoDe(yo)} />
            {r.abajo ? <FilaRank p={r.abajo} max={max} detalle={textoDistancia(r.abajo, yo, 'abajo')} foto={fotoDe(r.abajo)} onFoto={onFoto} />
              : <p className="px-3.5 py-3 text-[13px] text-tinta2">Nadie tiene menos asistencias que tú.</p>}
          </ListaRank>
        </>
      )}
    </>
  );
}

export default function PerfilPage() {
  const { sesion } = useSesion();
  const toast = useToast();
  const { fotoDe: fotoDir } = useDirectorio();
  const hoy = hoyISO();
  const [modo, setModo] = useState<Modo>('actual');
  const [mes, setMes] = useState(Number(hoy.slice(5, 7)));
  const [anio, setAnio] = useState(hoy.slice(0, 4));
  const { desde, hasta } = rangoDe(modo, mes, anio);

  const perfil = useQuery({ queryKey: ['perfil', desde, hasta], queryFn: () => api.pdPerfil(desde, hasta) });
  const ranking = useQuery({ queryKey: ['ranking', desde, hasta], queryFn: () => api.pdRankingAsistencia(desde, hasta) });
  const foto = useCambiarFoto();

  if (!sesion) return null;
  // Como en la app anterior: cada persona cambia su propia foto; el Administrador de sistema, la de cualquiera.
  const esAdmin = sesion.permisos === ROL_ADMIN;
  const miClave = ranking.data?.yo?.clave ?? sesion.usuario;
  const fotoDe = (p: { clave: string; foto_url?: string | null }) => foto.recientes[p.clave] ?? p.foto_url ?? fotoDir(p.clave);
  const miFoto = fotoDe({ clave: miClave, foto_url: ranking.data?.yo?.foto_url });
  const p = perfil.data;

  return (
    <Pagina titulo="Mi perfil" atras="/" formulario>
      <input ref={foto.ref} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={foto.alElegir} />

      <Card className="flex items-center gap-4">
        <div className="relative shrink-0">
          <Avatar nombre={sesion.nombre} clave={miClave} foto={miFoto} tam="xl" />
          <button type="button" onClick={() => foto.elegir(miClave)} disabled={!!foto.subiendo} aria-label="Cambiar mi foto" title="Cambiar mi foto"
            className="absolute -right-2 -bottom-2 grid size-11 place-items-center rounded-full border-[3px] border-surf bg-boton text-white hover:bg-boton-hover">
            {foto.subiendo === miClave ? <Spinner /> : <Camera size={18} strokeWidth={TRAZO} />}
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="titulo text-[22px] leading-tight">{sesion.nombre}</h2>
          <p className="text-tinta2">Clave {sesion.usuario} · {sesion.permisos}</p>
          <Button variante="fantasma" tam="sm" className="mt-1 -ml-2.5" icono={<Settings size={16} strokeWidth={TRAZO} />}
            onClick={() => toast.info('El cambio de contraseña y el tema están en Ajustes: toca tu foto, arriba a la derecha.')}>Ajustes y contraseña</Button>
        </div>
      </Card>

      <TarjetaAnual esAdmin={esAdmin} />

      <Segmented<Modo> etiqueta="Período" valor={modo} onCambio={setModo} opciones={[{ valor: 'actual', texto: 'Mes actual' }, { valor: 'mes', texto: 'Otro mes' }, { valor: 'anual', texto: 'Año' }]} />
      {modo !== 'actual' && (
        <div className="grid grid-cols-2 gap-3">
          {modo === 'mes' && (
            <Field etiqueta="Mes" htmlFor="pf-mes">
              <Select id="pf-mes" value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{nombreMes(i + 1)[0].toUpperCase() + nombreMes(i + 1).slice(1)}</option>)}
              </Select>
            </Field>
          )}
          <Field etiqueta="Año" htmlFor="pf-anio"><Input id="pf-anio" inputMode="numeric" maxLength={4} className="tabular-nums" value={anio} onChange={(e) => setAnio(e.target.value.replace(/\D/g, '').slice(0, 4))} /></Field>
        </div>
      )}

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="titulo min-w-0 flex-1 text-[19px]">Asistencia a emergencias</h3>
          {p ? <Badge className="tabular-nums">Del {fFecha(p.desde)} al {fFecha(p.hasta)}</Badge> : perfil.isPending && <Skeleton className="h-[22px] w-44" />}
        </div>
        {ranking.isPending ? <div className="flex flex-col gap-3"><Skeleton className="h-[170px] rounded-[14px]" /><ListaSkeleton filas={3} /></div>
          : ranking.isError ? <ErrorState titulo="No pudimos cargar la clasificación" error={ranking.error} onReintentar={() => void ranking.refetch()} />
          : ranking.data ? <Clasificacion r={ranking.data} miClave={miClave} fotoDe={fotoDe} onFoto={esAdmin ? foto.elegir : undefined} /> : null}
      </Card>

      <div className="eyebrow">Mis guardias del período</div>
      {perfil.isPending ? <KpisSkeleton n={5} />
        : perfil.isError ? <ErrorState error={perfil.error} onReintentar={() => void perfil.refetch()} />
        : p ? (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <TarjetaGuardias titulo="Diurnas" icono={<Sun size={19} strokeWidth={TRAZO} />} v={p.diurnaV} c={p.diurnaC} j={p.diurnaJ} />
              <TarjetaGuardias titulo="Nocturnas" icono={<Moon size={19} strokeWidth={TRAZO} />} v={p.nocturnaV} c={p.nocturnaC} j={p.nocturnaJ} />
            </div>
            <Kpis className="grid-cols-3!">
              <KPI etiqueta="Guardias asistidas" valor={p.totalGuardias} />
              <KPI etiqueta="Emergencias en guardia" valor={p.emergenciasEnGuardia} />
              <KPI etiqueta="Asistencia" valor={`${p.pctAsistencia} %`} detalle="Del total de emergencias" />
            </Kpis>
            <div className="eyebrow mt-1">Partes con asistencia</div>
            <PartesConAsistencia lista={p.partesAsistencia ?? []} />
          </>
        ) : null}
    </Pagina>
  );
}
