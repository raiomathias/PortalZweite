import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import * as api from '@/api';
import { Titulo } from '@/components/layout/Pagina';
import { Button, EmptyState, ErrorState, ListaSkeleton, TRAZO } from '@/components/ui';
import { hoyISO } from '@/lib/fechas';
import { diaLibre, semanaLibre } from '@/lib/porRevisar';
import { ListaTurnosDia, PanelTurnosDia, type HojaTurnosDia } from './TurnosDia';
import { ListaTurnos, PanelTurnos, type HojaTurnos } from './TurnosSemanales';

const MAS = <Plus size={16} strokeWidth={TRAZO} />;
/** Una de las dos listas: lo vigente y próximo a la vista, lo anterior al pedirlo. */
function Bloque({ titulo, detalle, nuevo, q, proximos, anteriores, vacio }: {
  titulo: string; detalle: string; nuevo: ReactNode; q: { isPending: boolean; isError: boolean; error: Error | null; refetch: () => unknown };
  proximos: ReactNode | null; anteriores: { n: number; lista: () => ReactNode }; vacio: string;
}) {
  const [ver, setVer] = useState(false);
  return (
    <section aria-label={titulo} className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h3 className="text-[16px] font-semibold">{titulo}</h3><p className="text-[12.5px] text-tinta2">{detalle}</p></div>{nuevo}</div>
      {q.isPending ? <ListaSkeleton filas={4} />
        : q.isError ? <ErrorState titulo="No se pudieron cargar los turnos" error={q.error} onReintentar={() => void q.refetch()} />
        : (
          <>
            {proximos ?? <EmptyState tipo="guardias" titulo="Nada asignado desde hoy" texto={vacio} />}
            {anteriores.n > 0 && <Button variante="fantasma" tam="sm" className="h-11 self-start lg:h-9" aria-expanded={ver} onClick={() => setVer((x) => !x)}>{ver ? 'Ocultar anteriores' : `Ver anteriores (${anteriores.n})`}</Button>}
            {ver && anteriores.lista()}
          </>
        )}
    </section>
  );
}

/** Guardias › Turnos: los de la semana y los de un día (fines de semana y fechas especiales), según la Orden del Día. */
export default function TurnosPage() {
  const hoy = hoyISO();
  const loc = useLocation(), nav = useNavigate();
  const qt = useQuery({ queryKey: ['admin', 'turnos'], queryFn: () => api.pdAdminTurnos(null, null), staleTime: 60_000 });
  const qd = useQuery({ queryKey: ['admin', 'turnos-dia'], queryFn: () => api.pdAdminTurnosDia(null, null), staleTime: 60_000 });
  const turnos = useMemo(() => (Array.isArray(qt.data) ? qt.data : []), [qt.data]);
  const turnosDia = useMemo(() => (Array.isArray(qd.data) ? qd.data : []), [qd.data]);
  const [hoja, setHoja] = useState<HojaTurnos>(null);
  const [hojaDia, setHojaDia] = useState<HojaTurnosDia>(null);
  // Desde «Por revisar» se llega con la semana que falta: se abre el formulario una sola vez.
  const nuevo = (loc.state as { nuevo?: string } | null)?.nuevo;
  useEffect(() => {
    if (!nuevo || !qt.isSuccess) return;
    setHoja({ vista: 'editar', id: null, desde: semanaLibre(turnos, nuevo) });
    nav(loc.pathname, { replace: true, state: null });
  }, [nuevo, qt.isSuccess]); // eslint-disable-line react-hooks/exhaustive-deps

  const fecha = (t: { fecha: string }) => String(t.fecha).slice(0, 10);
  const sem = [...turnos].sort((a, b) => a.desde.localeCompare(b.desde)), dia = [...turnosDia].sort((a, b) => (fecha(a) + a.tipo).localeCompare(fecha(b) + b.tipo));
  const semProx = sem.filter((t) => t.hasta >= hoy), semAnt = sem.filter((t) => t.hasta < hoy).reverse();
  const diaProx = dia.filter((t) => fecha(t) >= hoy), diaAnt = dia.filter((t) => fecha(t) < hoy).reverse();
  const verSem = (t: { id: number }) => setHoja({ vista: 'ver', id: t.id }), verDia = (t: { id: number }) => setHojaDia({ vista: 'ver', id: t.id });
  return (
    <>
      <Titulo detalle="Quiénes están de turno según la Orden del Día. Toca uno para ver el grupo o editarlo.">Turnos</Titulo>
      <div className="flex flex-col gap-7 lg:flex-row">
        <Bloque titulo="Turnos de la semana" detalle="Oficial, responsable y grupo." q={qt} vacio="Asigna el turno de la próxima semana."
          nuevo={<Button tam="sm" className="h-11 lg:h-9" disabled={!qt.isSuccess} icono={MAS} onClick={() => setHoja({ vista: 'editar', id: null, desde: semanaLibre(turnos, hoy) })}>Turno de la semana</Button>}
          proximos={semProx.length ? <ListaTurnos turnos={semProx} onAbrir={verSem} /> : null} anteriores={{ n: semAnt.length, lista: () => <ListaTurnos turnos={semAnt} onAbrir={verSem} /> }} />
        <Bloque titulo="Turnos de un día" detalle="Fines de semana y fechas especiales." q={qd} vacio="Agrega los turnos de fin de semana o de fechas especiales."
          nuevo={<Button tam="sm" className="h-11 lg:h-9" disabled={!qd.isSuccess} icono={MAS} onClick={() => setHojaDia({ vista: 'editar', id: null, fecha: diaLibre(turnosDia, hoy) })}>Turno de un día</Button>}
          proximos={diaProx.length ? <ListaTurnosDia turnos={diaProx} onAbrir={verDia} /> : null} anteriores={{ n: diaAnt.length, lista: () => <ListaTurnosDia turnos={diaAnt} onAbrir={verDia} /> }} />
      </div>
      <PanelTurnos hoja={hoja} setHoja={setHoja} turnos={turnos} />
      <PanelTurnosDia hoja={hojaDia} setHoja={setHojaDia} turnos={turnosDia} />
    </>
  );
}
