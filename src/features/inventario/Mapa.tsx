import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, List, QrCode } from 'lucide-react';
import { Titulo } from '@/components/layout/Pagina';
import { Button, Card, Chip, EmptyState, KPI, Kpis, Punto, Segmented, Sheet } from '@/components/ui';
import { carroDe, textoEstadoCarro, tonoEstadoCarro } from '@/lib/carros';
import { AvisoEstadoCarro } from './Carros';
import { colorMaquina, plural } from '@/lib/formato';
import { cargasVencidas } from '@/lib/inventario';
import { Entrada, FilaItem, I, ordenarItems, useInv } from './comunes';

type Lado = 'izq' | 'der';
const IZQ = ['G1', 'G3', 'G5'];
const DER = ['G2', 'G4', 'G6'];
const FIJAS = ['Techo', 'Cabina', 'GR'];
const norma = (s?: string | null) => (s || '').trim().toLowerCase();
const tituloDe = (c: string) => (norma(c) === 'gr' ? 'Trasera (GR)' : c);

interface Caja { c: string; x: number; y: number; w: number; h: number }
/** Posiciones del lado izquierdo (la cabina queda a la izquierda); el derecho es su espejo. */
function cajas(lado: Lado): Caja[] {
  const gs = lado === 'izq' ? IZQ : DER;
  const base: Caja[] = [
    { c: 'Techo', x: 104, y: 16, w: 196, h: 28 }, { c: 'Cabina', x: 14, y: 90, w: 78, h: 48 },
    { c: gs[0], x: 104, y: 52, w: 62, h: 84 }, { c: gs[1], x: 170, y: 52, w: 62, h: 84 }, { c: gs[2], x: 236, y: 52, w: 62, h: 84 },
    { c: 'GR', x: 302, y: 52, w: 42, h: 84 },
  ];
  return lado === 'izq' ? base : base.map((b) => ({ ...b, x: 356 - b.x - b.w }));
}

function Carro({ maquina, lado, existentes, cuenta, onAbrir }: { maquina: string; lado: Lado; existentes: Map<string, string>; cuenta: (c: string) => number; onAbrir: (c: string) => void }) {
  const tecla = (c: string) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAbrir(c); } };
  return (
    <svg viewBox="0 0 356 180" role="group" aria-label={`Carro ${maquina}, lado ${lado === 'izq' ? 'izquierdo' : 'derecho'}`} className="mx-auto block h-auto w-full max-w-[600px]">
      <g transform={lado === 'izq' ? undefined : 'translate(356 0) scale(-1 1)'} aria-hidden>
        <path d="M8 150 V98 Q8 84 20 80 L46 50 Q50 44 58 44 H96 V150Z" className="fill-azul-300" />
        <path d="M26 84 L50 54 H88 V84Z" className="fill-lateral" opacity=".85" />
        <rect x="96" y="40" width="252" height="110" rx="8" fill={colorMaquina(maquina)} opacity=".9" />
        <rect x="8" y="144" width="340" height="8" rx="3" className="fill-oro-400" />
        <rect x="60" y="34" width="20" height="10" rx="4" className="fill-oro-400" />
        <circle cx="58" cy="156" r="18" className="fill-lateral" /><circle cx="58" cy="156" r="7" className="fill-azul-300" />
        <circle cx="290" cy="156" r="18" className="fill-lateral" /><circle cx="290" cy="156" r="7" className="fill-azul-300" />
      </g>
      {cajas(lado).filter((b) => existentes.has(norma(b.c))).map((b) => {
        const real = existentes.get(norma(b.c))!; const n = cuenta(real); const cx = b.x + b.w / 2; const cy = b.y + b.h / 2;
        return (
          <g key={b.c} role="button" tabIndex={0} aria-label={`${tituloDe(b.c)}: ${plural(n, 'ítem', 'ítems')}`} onClick={() => onAbrir(real)} onKeyDown={tecla(real)} className="group cursor-pointer outline-none">
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="6" strokeWidth="1.6" className="fill-surf stroke-pri transition-[fill] duration-150 group-hover:fill-pri-soft group-focus-visible:fill-pri-soft group-focus-visible:stroke-[3.5]" />
            {b.h < 40
              ? <text x={cx} y={cy + 5} textAnchor="middle" className="pointer-events-none fill-tinta font-titulo text-[15px] font-bold">{b.c} · {n}</text>
              : <>
                <text x={cx} y={cy + 1} textAnchor="middle" className="pointer-events-none fill-tinta font-titulo text-[15px] font-bold">{b.c}</text>
                <text x={cx} y={cy + 15} textAnchor="middle" className="pointer-events-none fill-tinta2 text-[10.5px] font-medium">{b.w < 50 ? n : plural(n, 'ítem', 'ítems')}</text>
              </>}
          </g>
        );
      })}
    </svg>
  );
}

export default function Mapa() {
  const { datos, permisos, abrir, irA, abrirQR } = useInv();
  const [params] = useSearchParams();
  const pedida = params.get('maquina');
  const [maquina, setMaquina] = useState(pedida && datos.maquinas.includes(pedida) ? pedida : datos.maquinas[0] ?? '');
  const [lado, setLado] = useState<Lado>('izq');
  const [abierta, setAbierta] = useState<string | null>(null);
  useEffect(() => { if (!datos.maquinas.includes(maquina)) setMaquina(datos.maquinas[0] ?? ''); }, [datos.maquinas, maquina]);

  const deMaquina = useMemo(() => datos.inventario.filter((i) => i.maquina === maquina), [datos.inventario, maquina]);
  // Cortinas reales de la máquina (más las que tengan material asignado).
  const cortinas = useMemo(() => {
    const m = new Map<string, string>();
    datos.cortinas.filter((c) => c.maquina === maquina).forEach((c) => { if (c.cortina && !m.has(norma(c.cortina))) m.set(norma(c.cortina), c.cortina); });
    deMaquina.forEach((i) => { if (i.cortina && !m.has(norma(i.cortina))) m.set(norma(i.cortina), i.cortina); });
    return m;
  }, [datos.cortinas, deMaquina, maquina]);
  const enCarro = new Set([...IZQ, ...DER, ...FIJAS].map(norma));
  const otras = [...cortinas.entries()].filter(([k]) => !enCarro.has(k)).map(([, v]) => v);
  const cuenta = (c: string) => deMaquina.filter((i) => i.cortina === c).length;
  const items = useMemo(() => (abierta == null ? [] : ordenarItems(deMaquina.filter((i) => i.cortina === abierta))), [abierta, deMaquina]);

  if (!datos.maquinas.length) return <EmptyState tipo="inventario" titulo="Aún no hay máquinas" texto="Cuando se registren máquinas y material aparecerán aquí." />;
  return (
    <>
      <Titulo detalle="Elige la máquina y toca un compartimento para ver su material y su bitácora.">Mapa del carro</Titulo>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Máquina" className="flex min-w-0 flex-1 flex-wrap gap-2">
          {datos.maquinas.map((m) => {
            const e = carroDe(datos.carros, m)?.estado;
            return (
              <Chip key={m} activo={m === maquina} contorno className="h-11 px-4 lg:h-9" onClick={() => setMaquina(m)} title={e ? textoEstadoCarro(e) : undefined}>
                {e && e !== 'en_servicio' && <Punto tono={tonoEstadoCarro(e)} />}{m}
              </Chip>
            );
          })}
        </div>
        <Button variante="secundario" tam="sm" className="h-11 lg:h-9" icono={<QrCode {...I} />} onClick={abrirQR}>Escanear QR</Button>
      </div>
      {(() => { const c = carroDe(datos.carros, maquina); return c ? <AvisoEstadoCarro nombre={maquina} estado={c.estado} motivo={c.estado_motivo} /> : null; })()}
      <Card className="flex flex-col gap-3">
        <Segmented<Lado> etiqueta="Lado del carro" valor={lado} onCambio={setLado} className="mx-auto w-full max-w-[420px]"
          opciones={[{ valor: 'izq', texto: 'Lado izquierdo' }, { valor: 'der', texto: 'Lado derecho' }]} />
        <Carro maquina={maquina} lado={lado} existentes={cortinas} cuenta={cuenta} onAbrir={setAbierta} />
        <p className="text-center text-[12.5px] text-tinta2">{lado === 'izq' ? 'Compartimentos G1, G3 y G5.' : 'Compartimentos G2, G4 y G6.'} Cabina, techo y trasera se ven desde ambos lados.</p>
        {otras.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-linea pt-3">
            <span className="eyebrow">Otras ubicaciones</span>
            <div className="flex flex-wrap gap-2">{otras.map((c) => <Chip key={c} contorno className="h-11 lg:h-9" onClick={() => setAbierta(c)}>{c} · {cuenta(c)}</Chip>)}</div>
          </div>
        )}
      </Card>
      <Kpis>
        <KPI etiqueta={`Ítems en ${maquina}`} valor={deMaquina.length} />
        <KPI etiqueta="No operativos" valor={deMaquina.filter((i) => i.estado_operativo !== 'Operativo').length} />
        <KPI etiqueta="Intervenciones vencidas" valor={cargasVencidas(deMaquina).length} />
      </Kpis>

      <Sheet abierto={abierta != null} onCerrar={() => setAbierta(null)} titulo={`${maquina} · ${tituloDe(abierta ?? '')}`}
        descripcion={items.length ? `${plural(items.length, 'ítem', 'ítems')} en este compartimento` : undefined}
        pie={<>
          <Button variante="secundario" icono={<List {...I} />} onClick={() => { const c = abierta!; setAbierta(null); irA('lista', { maquina, cortina: c }); }}>Ver en la lista</Button>
          {permisos.puede_ver && <Button variante="secundario" icono={<ClipboardList {...I} />} onClick={() => { const c = abierta!; setAbierta(null); irA('bitacora', { maquina, cortina: c }); }}>Bitácora</Button>}
        </>}>
        {items.length
          ? <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {items.map((it, i) => <Entrada key={it.uid_inventario} i={i} className="border-b border-linea last:border-b-0"><FilaItem item={it} detalle={[it.subcategoria, it.uid_inventario, it.posicion].filter(Boolean).join(' · ')} onClick={() => abrir(it.uid_inventario)} /></Entrada>)}
          </div>
          : <EmptyState tipo="inventario" titulo="Compartimento vacío" texto="Aún no hay material asignado aquí." />}
      </Sheet>
    </>
  );
}
