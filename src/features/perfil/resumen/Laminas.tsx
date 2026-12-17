import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ResumenAnual } from '@/api/types';
import escudoUrl from '@/illustrations/escudo.webp';
import { fechaLarga, hm, iniciales, insignias, mesMax, MESES_CORTOS, mismaDupla, nf, primerNombre, tiposTop, type IdLamina } from './datos';
import { Brasas, Confeti, IlusCarro, IlusCompartidos, IlusDupla, IlusEscudo, IlusNoche, IlusReloj, Medalla } from './Ilustraciones';

type Estilo = CSSProperties & Record<`--${string}`, string | number>;
const NOMBRE_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const COLORES_TIPO = ['#ff7a45', '#ffb547', '#f2c318', '#ffe08a', 'rgba(255,255,255,.55)'];

/** Número que cuenta desde 0 (o que aparece fijo en la imagen para compartir). */
function Contador({ n, fijo }: { n: number; fijo?: boolean }) {
  const [v, setV] = useState(fijo ? n : 0);
  const raf = useRef(0);
  useEffect(() => {
    if (fijo || matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(n); return; }
    const ini = performance.now();
    const paso = (t: number) => {
      const p = Math.min(1, (t - ini) / 1300);
      setV(Math.round(n * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf.current = requestAnimationFrame(paso);
    };
    raf.current = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf.current);
  }, [n, fijo]);
  return <>{nf(v)}</>;
}

function Lamina({ ilus, children }: { ilus: ReactNode; children: ReactNode }) {
  return (
    <div className="rs-lamina">
      <div className="rs-ilus rs-entra">{ilus}</div>
      <div className="rs-texto rs-anim">{children}</div>
    </div>
  );
}

export interface PropsLamina { id: IdLamina; r: ResumenAnual; enCurso: boolean; fijo?: boolean; acciones?: ReactNode }

export function ContenidoLamina({ id, r, enCurso, fijo, acciones }: PropsLamina) {
  const pn = primerNombre(r.nombre);
  switch (id) {
    case 'portada': {
      const vacio = r.emergencias === 0 && r.guardias === 0;
      return (
        <Lamina ilus={<>{!fijo && <Brasas />}<IlusEscudo /></>}>
          <div className="rs-eyebrow">Segunda Compañía · Germania</div>
          <div className="rs-cifra">{r.anio}</div>
          <div className="rs-unidad">{r.nombre}</div>
          <p className="rs-frase">
            {vacio ? `Todavía no hay emergencias ni guardias tuyas registradas en ${r.anio}.`
              : enCurso ? 'Un año de servicio en la Segunda. Esto es lo que llevas hasta el 30 de noviembre.' : 'Un año de servicio en la Segunda. Esto es lo que hiciste hasta el 30 de noviembre.'}
          </p>
        </Lamina>
      );
    }
    case 'emergencias': {
      const pct = r.totalCia ? Math.round((r.emergencias / r.totalCia) * 100) : 0;
      return (
        <Lamina ilus={<IlusCarro />}>
          <div className="rs-eyebrow">Saliste a</div>
          <div className="rs-cifra"><Contador n={r.emergencias} fijo={fijo} /></div>
          <div className="rs-unidad">{r.emergencias === 1 ? 'emergencia' : 'emergencias'}</div>
          <p className="rs-frase">Estuviste en <b>{pct}%</b> de las {nf(r.totalCia)} emergencias de la compañía {enCurso ? 'hasta el 30 de noviembre' : 'hasta el 30 de noviembre'}.</p>
        </Lamina>
      );
    }
    case 'horas': {
      const h = Math.round(r.minutos / 60), dias = r.minutos / 1440;
      return (
        <Lamina ilus={<IlusReloj minutos={r.minutos} />}>
          <div className="rs-eyebrow">Tiempo en emergencias</div>
          <div className="rs-cifra">{h >= 1 ? <><Contador n={h} fijo={fijo} /><small>h</small></> : <><Contador n={r.minutos} fijo={fijo} /><small>min</small></>}</div>
          <div className="rs-unidad">{dias >= 1 ? `Equivale a ${nf(Math.round(dias * 10) / 10)} ${Math.round(dias * 10) === 10 ? 'día' : 'días'} sin parar` : 'de trabajo en terreno'}</div>
          {r.larga && <p className="rs-frase">La más larga fue un <b>{r.larga.tipo}</b> el {fechaLarga(r.larga.fecha)}: <b>{hm(r.larga.min)}</b> desde la salida hasta el término.</p>}
        </Lamina>
      );
    }
    case 'tipos': {
      const tipos = tiposTop(r), max = Math.max(...tipos.map((t) => t.n), 1), top = tipos[0];
      return (
        <Lamina ilus={
          <div className="rs-tipos">
            {tipos.map((t, i) => (
              <div key={t.acto} className="rs-tipo"><span>{t.acto}</span><b>{t.n}</b><i style={{ '--w': `${(t.n / max) * 100}%`, '--c': COLORES_TIPO[i] ?? COLORES_TIPO[4], '--d': `${0.2 + i * 0.12}s` } as Estilo} /></div>
            ))}
          </div>
        }>
          <div className="rs-eyebrow">Lo que más atendiste</div>
          <div className="rs-unidad grande">{top.acto}</div>
          <p className="rs-frase"><b>{top.n} {top.n === 1 ? 'vez' : 'veces'}</b>. Tu tipo de emergencia más frecuente del año.</p>
        </Lamina>
      );
    }
    case 'guardias': {
      const extra = [r.jefe ? <><b>{r.jefe}</b> como jefe</> : null, r.conductor ? <><b>{r.conductor}</b> como conductor</> : null].filter(Boolean);
      if (r.noches === 0) {
        return (
          <Lamina ilus={<IlusNoche noches={0} />}>
            <div className="rs-eyebrow">Hiciste guardia</div>
            <div className="rs-cifra"><Contador n={r.guardias} fijo={fijo} /></div>
            <div className="rs-unidad">{r.guardias === 1 ? 'vez' : 'veces'}</div>
            <p className="rs-frase">Turnos en el cuartel, listos para salir{extra.length ? <>: {extra[0]}{extra[1] && <> y {extra[1]}</>}</> : ''}.</p>
          </Lamina>
        );
      }
      return (
        <Lamina ilus={<IlusNoche noches={r.noches} />}>
          <div className="rs-eyebrow">Hiciste guardia nocturna</div>
          <div className="rs-cifra"><Contador n={r.noches} fijo={fijo} /></div>
          <div className="rs-unidad">{r.noches === 1 ? 'noche' : 'noches'}</div>
          <p className="rs-frase">
            Mientras Puerto Montt dormía, el cuartel estaba listo para salir. En total sumaste <b>{r.guardias} {r.guardias === 1 ? 'guardia' : 'guardias'}</b>
            {extra.length ? <>, {extra[0]}{extra[1] && <> y {extra[1]}</>}</> : ''}.
          </p>
        </Lamina>
      );
    }
    case 'mes': {
      const { i: iMax, n: nMax } = mesMax(r);
      return (
        <Lamina ilus={
          <div className="rs-meses">
            {r.meses.map((m, i) => (
              <div key={i} className={`rs-mes${i === iMax ? ' max' : ''}`}>
                {i === iMax && <em>{m}</em>}
                <i style={{ '--h': `${Math.max(3, (m / Math.max(nMax, 1)) * 82)}%`, '--d': `${0.1 + i * 0.05}s` } as Estilo} />
                <small>{MESES_CORTOS[i]}</small>
              </div>
            ))}
          </div>
        }>
          <div className="rs-eyebrow">Tu mes más intenso</div>
          <div className="rs-unidad grande" style={{ textTransform: 'capitalize' }}>{NOMBRE_MES[iMax]}</div>
          <p className="rs-frase"><b>{nMax} {nMax === 1 ? 'emergencia' : 'emergencias'}</b> en un solo mes.</p>
        </Lamina>
      );
    }
    case 'compartidos': {
      const lista = (r.companeros?.length ? r.companeros : r.companero ? [r.companero] : []).slice(0, 3);
      const c = lista[0];
      return (
        <Lamina ilus={<IlusCompartidos yo={iniciales(r.nombre)} otros={lista.map((x) => ({ ini: iniciales(x.nombre), juntos: x.juntos }))} />}>
          <div className="rs-eyebrow">Más llamados compartidos</div>
          <div className="rs-unidad grande">{c.nombre}</div>
          <p className="rs-frase">
            Salieron juntos a <b>{c.juntos} {c.juntos === 1 ? 'llamado' : 'llamados'}</b>. Nadie compartió más emergencias contigo
            {lista.length > 1 && <>; le siguen <b>{lista.slice(1).map((x) => x.nombre).join(' y ')}</b></>}.
          </p>
        </Lamina>
      );
    }
    case 'dupla': {
      const d = r.dupla!, mismo = mismaDupla(r);
      return (
        <Lamina ilus={<IlusDupla yo={iniciales(r.nombre)} otro={iniciales(d.nombre)} juntos={d.juntos} />}>
          <div className="rs-eyebrow">Tu dupla del año</div>
          <div className="rs-unidad grande">{d.nombre}</div>
          <p className="rs-frase">
            {mismo
              ? <>Compartieron <b>{d.juntos} llamados</b>: es con quien más saliste y tú también eres su dupla.</>
              : <>Compartieron <b>{d.juntos} llamados</b>. Las duplas se arman para toda la compañía, una por persona, y son las mismas para los dos.</>}
          </p>
        </Lamina>
      );
    }
    case 'insignias': {
      const ins = insignias(r), logradas = ins.filter((x) => x.ok).length;
      return (
        <Lamina ilus={
          <>
            {logradas > 0 && !fijo && <Confeti />}
            <div className="rs-insignias">
              {ins.map((x, k) => (
                <div key={x.id} className={`rs-insignia${x.ok ? '' : ' bloq'}`} style={{ '--d': `${0.15 + k * 0.12}s` } as Estilo}>
                  <Medalla i={x} /><strong>{x.titulo}</strong><small>{x.ok ? x.detalle : 'Aún no'}</small>
                </div>
              ))}
            </div>
          </>
        }>
          <div className="rs-eyebrow">Insignias</div>
          <div className="rs-unidad">{logradas ? `Ganaste ${logradas} de ${ins.length}` : `El ${r.anio + 1} es tuyo`}</div>
          <p className="rs-frase">{logradas === ins.length ? 'Las ganaste todas. Un año para recordar.' : logradas ? 'Las que faltan quedan como desafío para el próximo año.' : `Este año no alcanzaste ninguna. Quedan como meta para el ${r.anio + 1}.`}</p>
        </Lamina>
      );
    }
    case 'resumen': {
      const logradas = insignias(r).filter((x) => x.ok);
      const comp = (r.companeros?.length ? r.companeros : r.companero ? [r.companero] : []).slice(0, 3);
      const tipos = tiposTop(r, 3).filter((t) => t.acto !== 'Otros').slice(0, 3);
      const { i: iMax, n: nMax } = mesMax(r);
      return (
        <div className="rs-lamina rs-wr">
          <div className="rs-wr-cab rs-entra">
            <img src={escudoUrl} alt="" />
            <div><strong>{r.nombre}</strong><small>Mi {r.anio} en la Segunda · Clave {r.clave}</small></div>
          </div>
          <div className="rs-wr-listas rs-anim">
            <div>
              <h4>Más llamados con</h4>
              {comp.length ? <ol>{comp.map((x) => <li key={x.clave}><span>{x.nombre}</span></li>)}</ol> : <p>Sin llamados compartidos</p>}
            </div>
            <div>
              <h4>Lo que más atendiste</h4>
              {tipos.length ? <ol>{tipos.map((t) => <li key={t.acto}><span>{t.acto}</span><em>{t.n}</em></li>)}</ol> : <p>Sin emergencias</p>}
            </div>
          </div>
          <div className="rs-wr-datos rs-anim">
            <div><h4>Emergencias</h4><b>{nf(r.emergencias)}</b></div>
            <div><h4>Horas en terreno</h4><b>{nf(Math.round(r.minutos / 60))}<small> h</small></b></div>
            <div><h4>Guardias</h4><b>{nf(r.guardias)}</b><small>{nf(r.noches)} {r.noches === 1 ? 'noche' : 'noches'}</small></div>
            <div><h4>Mes más intenso</h4><b className="txt">{nMax ? NOMBRE_MES[iMax] : '—'}</b></div>
          </div>
          {(r.dupla || logradas.length > 0) && (
            <div className="rs-wr-pie rs-anim">
              {r.dupla && <div><h4>Dupla del año</h4><b>{r.dupla.nombre}</b></div>}
              {logradas.length > 0 && <div className="rs-res-ins">{logradas.map((x) => <span key={x.id}>{x.titulo}</span>)}</div>}
            </div>
          )}
          <p className="rs-wr-gracias">Gracias por {enCurso ? 'este' : 'un'} año de servicio, {pn}.</p>
          {acciones}
        </div>
      );
    }
  }
}
