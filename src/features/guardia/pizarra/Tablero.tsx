import { useEffect, useRef, useState } from 'react';
import type { Pizarra, TopPizarra } from '@/api/types';
import { Avatar } from '@/components/ui';
import { Escudo } from '@/illustrations';
import { fFecha } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { CARROS, nombreApellido, PIEZAS_PIZARRA, textoEstado, textoLlamados } from '@/lib/pizarra';
import './pizarra.css';

/** Camas que cambiaron de persona desde la última actualización, para destacarlas un momento. */
function useRecientes(p: Pizarra): Set<number> {
  const antes = useRef<Map<number, string> | null>(null);
  const [nuevas, setNuevas] = useState<Set<number>>(new Set());
  useEffect(() => {
    const ahora = new Map(p.camas.map((c) => [c.cama, c.clave]));
    const previas = antes.current; antes.current = ahora;
    const n = previas ? p.camas.filter((c) => previas.get(c.cama) !== c.clave).map((c) => c.cama) : [];
    if (!n.length) return;
    setNuevas(new Set(n));
    const t = setTimeout(() => setNuevas(new Set()), 4000);
    return () => clearTimeout(t);
  }, [p.camas]);
  return nuevas;
}
const libres = (n: number) => (n === 0 ? 'Completa' : `${n} ${n === 1 ? 'libre' : 'libres'}`);

function Top({ titulo, filas, p }: { titulo: string; filas: TopPizarra[]; p: Pizarra }) {
  return (
    <section><h3>{titulo}</h3>
      {filas.length ? <ol>{filas.map((f, i) => <li key={f.clave}><span>{i + 1}</span><Avatar nombre={f.nombre} clave={f.clave} foto={f.foto_url} className="pzb-foto" /><span>{nombreApellido(f.nombre, f.clave, p.turno.personas)}</span><b>{f.n}</b></li>)}</ol> : <p>Aún sin registros este mes</p>}
    </section>
  );
}

/** La pizarra de la entrada. Con `onCama`, cada cama se puede tocar. */
export function Tablero({ p, onCama }: { p: Pizarra; onCama?: (cama: number) => void }) {
  const nuevas = useRecientes(p), t = p.turno;
  return (
    <div className="pzb"><div className="pzb-hoja">
      <div className="pzb-cab">
        <Escudo />
        <div><h2>NACHTWACHE</h2><p>Deutsche Feuerwehrkompanie<br />Technik und Umweltschutzwache<br />Stadt “Puerto Montt”</p></div>
        <MatPel />
      </div>
      <div className="pzb-ban" />
      <dl className="pzb-mando">
        <div><dt>Nachtwache Offizier</dt><dd>{t.oficial ?? '—'}</dd></div>
        <div><dt>Nachtwache Führer</dt><dd>{t.responsable_clave ?? t.responsable ?? '—'}</dd></div>
        <div><dt>Gruppe</dt><dd>{t.grupo ?? '—'}</dd></div>
        <div><dt>Datum</dt><dd>{fFecha(p.fecha)}</dd></div>
      </dl>
      <div className="pzb-zs">
        {PIEZAS_PIZARRA.map(({ pieza, camas }, z) => (
          <section key={pieza} className="pzb-z" aria-label={`Pieza ${pieza}`}>
            <h3>Zimmer {pieza}<small>{libres(camas.filter((n) => !p.camas.some((c) => c.cama === n)).length)}</small></h3>
            {z === 0 && <div className="pzb-ths" aria-hidden><span>Bett</span><span>Nombre</span><span>Carro</span><span>Sale a</span></div>}
            <ul>
              {camas.map((n) => {
                const c = p.camas.find((x) => x.cama === n);
                const nombre = c && nombreApellido(c.nombre, c.clave, t.personas);
                const q = c ? <><b>{nombre}</b><span>{c.clave} · {textoEstado(c, t.personas)}{c.noche !== p.fecha && ` · desde el ${fFecha(c.noche).slice(0, 5)}`}</span></> : 'Libre';
                return (
                  <li key={n} className={cn(!c && 'pzb-libre', nuevas.has(n) && 'pzb-nuevo')}>
                    <span className="pzb-n">{n}</span>
                    {onCama ? <button type="button" className="pzb-q" aria-label={`Cama ${n}, ${nombre ?? 'libre'}`} onClick={() => onCama(n)}>{q}</button> : <div className="pzb-q">{q}</div>}
                    {c && <div className="pzb-v">{CARROS.map((v) => <i key={v} className={c.carros.includes(v) ? 'on' : undefined}>{v}</i>)}</div>}
                    {c && <div className={cn('pzb-s', !c.llamados.length && 'falta')}>{textoLlamados(c.llamados) || 'Por asignar'}</div>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className="pzb-info"><span>Nachtwache Informationen</span><p>{p.aviso}</p></div>
      <div className="pzb-tops"><Top titulo="Top 3 emergencias del mes" filas={p.top_emergencias} p={p} /><Top titulo="Top 3 guardias del mes" filas={p.top_guardias} p={p} /></div>
      <p className="pzb-lema">“Einer für Alle und Alle für Einen”</p>
    </div></div>
  );
}

function MatPel() {
  const t = { textAnchor: 'middle' as const, fontFamily: 'Barlow Semi Condensed, sans-serif', fontWeight: 700 };
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label="Materiales peligrosos">
      <clipPath id="pzb-rombo"><path d="M50 2 98 50 50 98 2 50z" /></clipPath>
      <g clipPath="url(#pzb-rombo)"><path fill="#fff" d="M0 0h100v100H0z" /><path fill="#c81e1e" d="M0 0h100v27H0z" /><path fill="#f2c318" d="M0 27h100v14H0z" /><path fill="#14508f" d="M0 63h100v37H0z" /></g>
      <path d="M50 2 98 50 50 98 2 50z" fill="none" stroke="#111" strokeWidth="2.5" />
      <path d="M50 8c5 6 8 8 7 13a7 7 0 0 1-14 0c0-3 2-4 3-7l3 3z" fill="#fff" />
      <text x="50" y="51" fontSize="11.5" {...t}>MATERIALES</text><text x="50" y="60" fontSize="9.5" {...t}>PELIGROSOS</text>
    </svg>
  );
}
