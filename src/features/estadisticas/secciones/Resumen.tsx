import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Segmented, TRAZO } from '@/components/ui';
import { DIAS, FRANJAS, lblActo, nf, sCalidad, type Bloque } from '@/lib/estadisticas';
import { concentracion, datosResumen, etiquetasDe, partesEnTiempo, TITULO_GRAN, txtPct } from '@/lib/estadisticasVistas';
import { fFecha } from '@/lib/fechas';
import { COLOR_CATEGORIA, colorMaquina, fNum, plural, type Categoria } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { horasEnTiempo, horasPorParte, resumenHoras, txtHoras } from '@/lib/horasHombre';
import { useEstadisticas } from '../contexto';
import { Vacio } from '../Filtros';
import { Calor } from '../graficos';
import { GraficoConTabla } from '../GraficoTiempo';
import { BASE_ESTADISTICAS as B } from '../Navegacion';
import { Cifra, CifraMayor, Datos, Enlace, Hoja, ListaBarras, Reparto, Tramo } from '../piezas';
import { SinDuracion } from '../SinDuracion';

type Medida = 'partes' | 'horas' | 'asistentes';
type Calidad = Extract<Bloque, { tipo: 'calidad' }>['filas'];

/** Resumen: cuánto se trabajó, cómo va mes a mes, cuándo ocurre, en qué y con quiénes. */
export default function Resumen() {
  const { F, f } = useEstadisticas();
  const esc = useEsEscritorio();
  const [medida, setMedida] = useState<Medida>('partes');
  const r = useMemo(() => datosResumen(F), [F]);
  const horas = useMemo(() => resumenHoras(F.partes), [F]);
  const mediana = useMemo(() => concentracion(horasPorParte(F.partes)).mediana, [F]);
  const [faltan, setFaltan] = useState(false);
  const t = useMemo(() => ({ ...partesEnTiempo(F, f.gran), h: horasEnTiempo(F, f.gran).v }), [F, f.gran]);
  const calidad = useMemo((): Calidad => { const b = sCalidad(F.partes); return b.tipo === 'tarjeta' && b.hijos[0].tipo === 'calidad' ? b.hijos[0].filas : []; }, [F]);
  if (!F.partes.length && !F.guardias.length) return <Vacio que="registros" />;

  const etiquetas = etiquetasDe(t.bk), por = TITULO_GRAN[t.bk.gran], alto = esc ? 250 : 200;
  const conProblemas = calidad.filter((c) => c.n > 0);
  const control = (
    <Segmented<Medida> etiqueta="Dato del gráfico" valor={medida} onCambio={setMedida} className="no-imprimir max-sm:w-full [&>button]:px-3.5 max-sm:[&>button]:px-1 max-lg:[&>button]:h-11 sm:[&>button]:flex-none"
      opciones={[{ valor: 'partes', texto: 'Partes' }, { valor: 'horas', texto: 'Horas hombre' }, { valor: 'asistentes', texto: 'Asistentes' }]} />
  );
  return (
    <>
    <Hoja>
      <Tramo>
        <div className="grid gap-x-12 gap-y-6 @[640px]:grid-cols-[auto_1fr] @[640px]:items-end">
          <CifraMayor valor={fNum(r.partes)} texto="Partes de emergencia" detalle={`${nf(r.porSemana)} por semana`} />
          <div className="grid grid-cols-3 gap-4 @[640px]:border-l @[640px]:border-linea @[640px]:pl-10">
            <Cifra valor={txtHoras(horas.total)} texto="Horas hombre" detalle={`${txtHoras(horas.conHoras ? horas.total / horas.conHoras : 0)} por parte`} />
            <Cifra valor={nf(r.porParte)} texto="Asistentes por parte" a={`${B}/personas`} detalle={`${fNum(r.personas)} personas distintas`} />
            <Cifra valor={fNum(r.guardias)} texto="Guardias" a={`${B}/guardias`} detalle={`${fNum(r.nocturnas)} noct. · ${fNum(r.diurnas)} diurnas`} />
          </div>
        </div>
      </Tramo>

      <Tramo titulo={(medida === 'partes' ? 'Partes ' : medida === 'horas' ? 'Horas hombre ' : 'Asistentes por parte ') + por}>
        {medida === 'partes' && <GraficoConTabla control={control} alto={alto} etiquetas={etiquetas} aria={`Partes de emergencia ${por}`} series={[{ n: 'Partes', c: 'c1', v: t.partes }]} />}
        {medida === 'horas' && <GraficoConTabla control={control} alto={alto} etiquetas={etiquetas} aria={`Horas hombre ${por}`} txt={(n) => txtHoras(n * 60)} series={[{ n: 'Al llamado', c: 'c1', v: t.h.map((h) => h.llamado / 60) }, { n: 'Cubriendo cuartel', c: 'cuartel', v: t.h.map((h) => h.cuartel / 60) }]} />}
        {medida === 'asistentes' && <GraficoConTabla control={control} alto={alto} etiquetas={etiquetas} aria={`Promedio de asistentes por parte ${por}`} corto={(n) => nf(n)} series={[{ n: 'Asistentes por parte', c: 'c1', v: t.promedio }]} nota={(i) => `promedio de ${plural(t.partes[i], 'parte', 'partes')}`} />}
      </Tramo>

      <div className="grid gap-x-12 border-t border-linea @[760px]:grid-cols-2">
        <Tramo titulo="Cuándo ocurren" accion={<Enlace a={`${B}/horarios`}>Horarios</Enlace>} className="border-t-0">
          <Calor filas={DIAS} cols={FRANJAS.map((x) => x[0] + ' h')} M={r.calor} aria="Partes por día de la semana y franja horaria" />
          <p className="mt-2 text-[12px] text-tinta2">Cantidad de partes{r.sinHora ? `; ${plural(r.sinHora, 'parte', 'partes')} sin hora no se cuentan` : ''}.</p>
        </Tramo>
        <Tramo titulo="Qué actos" accion={<Enlace a={`${B}/actos`}>Todos los actos</Enlace>} className="@[760px]:border-t-0">
          <ListaBarras filas={r.actos.map(([a, n]) => ({ t: lblActo(a), v: n, txt: txtPct(n, r.partes) }))} />
        </Tramo>
      </div>
      <div className="grid gap-x-12 border-t border-linea @[760px]:grid-cols-2">
        <Tramo titulo="Quiénes asisten" accion={<Enlace a={`${B}/personas`}>Ver personas</Enlace>} className="border-t-0">
          <Reparto aria="Asistencias por categoría" partes={r.categorias.map((c) => ({ t: c.t, v: c.n, txt: fNum(c.n), color: COLOR_CATEGORIA[c.c as Categoria] }))} />
        </Tramo>
        <Tramo titulo="Con qué máquinas" accion={<Enlace a={`${B}/maquinas`}>Máquinas</Enlace>} className="@[760px]:border-t-0">
          <ListaBarras filas={r.maquinas.map(([q, n]) => ({ t: q, v: n, txt: txtPct(n, r.partes), color: colorMaquina(q) }))} />
        </Tramo>
      </div>

      <Tramo titulo="Más datos del período">
        <Datos filas={[
          ['Asistencias', fNum(r.asistencias), 'una por persona y parte'],
          ['Salidas de máquinas', fNum(r.salidas), `${nf(r.partes ? r.salidas / r.partes : 0)} por parte`],
          ['Duración promedio', r.duracion, `${plural(r.conDuracion, 'parte', 'partes')} con horas válidas`],
          ['Horas al llamado', txtHoras(horas.llamado), txtPct(horas.llamado, horas.total)],
          ['Horas cubriendo cuartel', txtHoras(horas.cuartel), txtPct(horas.cuartel, horas.total)],
          ['Horas por persona', txtHoras(horas.personas ? horas.total / horas.personas : 0), `promedio de ${plural(horas.personas, 'persona', 'personas')}`],
          ['Horas por parte', txtHoras(horas.conHoras ? horas.total / horas.conHoras : 0), `la mitad suma ${txtHoras(mediana)} o menos`],
          ['Día más activo', r.diaTop ? fFecha(r.diaTop[0]) : '—', r.diaTop ? plural(r.diaTop[1], 'parte', 'partes') : undefined],
        ]} />
        {horas.sinHoras.length > 0 && <p className="mt-3 text-[13px] text-tinta2"><button type="button" onClick={() => setFaltan(true)} className="-my-2.5 min-h-11 font-semibold text-pri underline-offset-2 hover:underline">{plural(horas.sinHoras.length, 'parte', 'partes')} sin duración</button> no {horas.sinHoras.length === 1 ? 'suma' : 'suman'} horas hombre.</p>}
      </Tramo>

      <details className="group es-tarjeta border-t border-linea">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 py-3 [&::-webkit-details-marker]:hidden">
          <span className="titulo text-[18px]">Calidad de los datos</span>
          <span className="min-w-0 flex-1 text-[13px] text-tinta2">{conProblemas.length ? plural(conProblemas.length, 'tema por revisar', 'temas por revisar') : 'Todo en orden'}</span>
          <ChevronDown size={18} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-tinta2 transition-transform group-open:rotate-180" />
        </summary>
        <ul className="pb-5 text-[13px]">
          {calidad.map((c) => (
            <li key={c.t} className="border-t border-linea/70 py-2.5">
              <div className="flex items-baseline gap-4"><span className="min-w-0 flex-1">{c.t}</span><b className="font-semibold tabular-nums">{fNum(c.n)}</b></div>
              {c.detalle && <p className="mt-0.5 text-[12.5px] [overflow-wrap:anywhere] text-tinta2">{c.detalle}</p>}
            </li>
          ))}
        </ul>
      </details>
    </Hoja>
    <SinDuracion abierto={faltan} onCerrar={() => setFaltan(false)} partes={horas.sinHoras} />
    </>
  );
}
