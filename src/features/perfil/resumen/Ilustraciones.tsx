import type { CSSProperties } from 'react';
import escudoUrl from '@/illustrations/escudo.webp';
import type { Insignia } from './datos';

type Estilo = CSSProperties & Record<`--${string}`, string | number>;
const FT = 'Barlow Semi Condensed, Arial Narrow, sans-serif';

export function Brasas({ n = 14 }: { n?: number }) {
  return (
    <div className="rs-brasas" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ left: `${8 + ((i * 61) % 84)}%`, '--t': `${3 + (i % 5) * 0.7}s`, '--d': `${(i * 0.37) % 3}s`, '--x': `${(i % 2 ? 1 : -1) * (10 + i * 3)}px` } as Estilo} />
      ))}
    </div>
  );
}

export function Confeti() {
  const cols = ['#f2c318', '#ff5a5a', '#4aa3ff', '#3fc68a', '#ffffff', '#b28bff'];
  return (
    <div className="rs-confeti" aria-hidden>
      {Array.from({ length: 34 }, (_, i) => {
        const a = (i / 34) * Math.PI * 2, r = 120 + (i % 5) * 30;
        return <i key={i} style={{ background: cols[i % 6], '--x': `${(Math.cos(a) * r).toFixed(0)}px`, '--y': `${(Math.sin(a) * r - 60).toFixed(0)}px`, '--r': `${i * 47}deg`, '--d': `${(i % 6) * 0.03}s` } as Estilo} />;
      })}
    </div>
  );
}

/** Escudo con halo, rayos que giran y laureles. */
export function IlusEscudo() {
  const hoja = (lado: 1 | -1, i: number) => {
    const a = lado > 0 ? 82 - i * 15 : 98 + i * 15, r = 104;
    const x = 150 + Math.cos((a * Math.PI) / 180) * r, y = 150 + Math.sin((a * Math.PI) / 180) * r;
    return (
      <g key={`${lado}${i}`} className="rs-fb" style={{ animation: `rs-pop .5s ${0.3 + i * 0.07}s both` }}>
        <ellipse cx={x.toFixed(1)} cy={y.toFixed(1)} rx="15" ry="6.5" fill={i % 2 ? '#4fb56c' : '#3a9a57'} transform={`rotate(${(a + 90 + (lado > 0 ? 28 : -28)).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})`} />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 300 300" aria-hidden>
      <defs><radialGradient id="rs-halo"><stop offset="0" stopColor="#f2c318" stopOpacity=".45" /><stop offset="1" stopColor="#f2c318" stopOpacity="0" /></radialGradient></defs>
      <circle cx="150" cy="150" r="140" fill="url(#rs-halo)" />
      <g style={{ transformOrigin: '150px 150px', animation: 'rs-girar 40s linear infinite' }}>
        {Array.from({ length: 16 }, (_, i) => <line key={i} x1="150" y1="150" x2="150" y2="10" stroke="rgba(242,195,24,.22)" strokeWidth={i % 2 ? 2 : 5} strokeLinecap="round" transform={`rotate(${i * 22.5} 150 150)`} />)}
      </g>
      {Array.from({ length: 7 }, (_, i) => hoja(1, i))}
      {Array.from({ length: 7 }, (_, i) => hoja(-1, i))}
      <image href={escudoUrl} x="85" y="62" width="130" height="176" preserveAspectRatio="xMidYMid meet" style={{ animation: 'rs-flotar 4s ease-in-out infinite' }} />
    </svg>
  );
}

/** Carro bomba en marcha con balizas. */
export function IlusCarro() {
  return (
    <svg viewBox="0 0 300 220" aria-hidden>
      <circle cx="118" cy="62" r="34" fill="#ff3b3b" opacity=".35" style={{ animation: 'rs-destello .5s steps(2) infinite' }} />
      <circle cx="146" cy="62" r="34" fill="#4aa3ff" opacity=".35" style={{ animation: 'rs-destello .5s steps(2) infinite', animationDelay: '.25s' }} />
      <g style={{ animation: 'rs-rebote .35s ease-in-out infinite' }}>
        <rect x="40" y="88" width="170" height="70" rx="8" fill="#c81e1e" />
        <rect x="40" y="132" width="170" height="8" fill="#f2c318" />
        <path d="M210 102h34l22 28v28h-56z" fill="#e02626" />
        <path d="M218 110h24l15 20h-39z" fill="#bfe3ff" />
        <rect x="54" y="74" width="140" height="8" rx="4" fill="#d9dde3" />
        <g stroke="#d9dde3" strokeWidth="3">{Array.from({ length: 8 }, (_, i) => <line key={i} x1={62 + i * 17} y1="74" x2={62 + i * 17} y2="82" />)}</g>
        <rect x="110" y="56" width="14" height="10" rx="3" fill="#ff4d4d" /><rect x="138" y="56" width="14" height="10" rx="3" fill="#4aa3ff" />
        <rect x="56" y="98" width="36" height="24" rx="3" fill="#a71616" /><rect x="100" y="98" width="36" height="24" rx="3" fill="#a71616" /><rect x="144" y="98" width="52" height="24" rx="3" fill="#a71616" />
        <text x="125" y="153" textAnchor="middle" fontFamily={FT} fontWeight="700" fontSize="13" fill="#fff">B-2</text>
      </g>
      <g fill="#1b1f26" stroke="#5a6170" strokeWidth="5"><circle cx="82" cy="162" r="17" /><circle cx="168" cy="162" r="17" /><circle cx="236" cy="162" r="17" /></g>
      <rect x="0" y="180" width="300" height="3" fill="rgba(255,255,255,.2)" />
      <g style={{ animation: 'rs-camino .6s linear infinite' }}><g fill="rgba(255,255,255,.55)">{Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 60} y="194" width="30" height="4" rx="2" />)}</g></g>
    </svg>
  );
}

/** Reloj con un anillo que se llena según las horas (500 h = anillo completo). */
export function IlusReloj({ minutos }: { minutos: number }) {
  const frac = Math.min(1, minutos / 30000), len = 2 * Math.PI * 100;
  return (
    <svg viewBox="0 0 300 300" aria-hidden>
      <circle cx="150" cy="150" r="100" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="16" />
      <circle cx="150" cy="150" r="100" fill="none" stroke="#f2c318" strokeWidth="16" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - Math.max(0.04, frac))} transform="rotate(-90 150 150)"
        style={{ '--len': len, animation: 'rs-trazo 1.8s cubic-bezier(.22,1,.36,1) both' } as Estilo} />
      <circle cx="150" cy="150" r="80" fill="rgba(255,255,255,.06)" />
      {Array.from({ length: 12 }, (_, i) => <line key={i} x1="150" y1="40" x2="150" y2={i % 3 ? 50 : 58} stroke="rgba(255,255,255,.6)" strokeWidth={i % 3 ? 2 : 4} strokeLinecap="round" transform={`rotate(${i * 30} 150 150)`} />)}
      <g style={{ transformOrigin: '150px 150px', animation: 'rs-girar 6s linear infinite' }}><line x1="150" y1="150" x2="150" y2="84" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></g>
      <g style={{ transformOrigin: '150px 150px', animation: 'rs-girar 72s linear infinite' }}><line x1="150" y1="150" x2="196" y2="150" stroke="#fff" strokeWidth="7" strokeLinecap="round" /></g>
      <circle cx="150" cy="150" r="8" fill="#f2c318" />
    </svg>
  );
}

/** Cuartel de noche: se encienden tantas ventanas como noches (una cada 3, hasta 12). */
export function IlusNoche({ noches }: { noches: number }) {
  const encendidas = Math.min(12, Math.ceil(noches / 3));
  return (
    <svg viewBox="0 0 300 260" aria-hidden>
      {Array.from({ length: 18 }, (_, i) => <circle key={i} cx={((i * 47) % 290) + 5} cy={((i * 29) % 110) + 6} r={i % 3 ? 1.4 : 2.4} fill="#fff" style={{ animation: `rs-titilar ${2 + (i % 4) * 0.6}s ${(i % 5) * 0.3}s ease-in-out infinite` }} />)}
      <g style={{ animation: 'rs-flotar 6s ease-in-out infinite' }}><circle cx="236" cy="54" r="30" fill="#fdf3c4" /><circle cx="250" cy="44" r="27" fill="#2a2470" /></g>
      <path d="M70 140 L150 98 L230 140 Z" fill="#3a2f8f" />
      <rect x="78" y="138" width="144" height="100" fill="#2e2675" />
      <rect x="132" y="112" width="36" height="14" rx="3" fill="#c81e1e" />
      <text x="150" y="123" textAnchor="middle" fontFamily={FT} fontWeight="700" fontSize="10" fill="#fff">2ª CÍA</text>
      {Array.from({ length: 12 }, (_, k) => {
        const f = Math.floor(k / 4), c = k % 4, on = k < encendidas;
        return <rect key={k} className={on ? 'rs-fb' : undefined} x={92 + c * 30} y={148 + f * 26} width="18" height="15" rx="2" fill={on ? '#ffd65c' : '#1c2a52'} style={on ? { animation: `rs-pop .4s ${0.4 + k * 0.08}s both` } : undefined} />;
      })}
      <rect x="0" y="238" width="300" height="22" fill="#1a1550" />
    </svg>
  );
}

/** Dos cascos que se juntan, con las emergencias compartidas al centro. */
export function IlusDupla({ yo, otro, juntos }: { yo: string; otro: string; juntos: number }) {
  return (
    <svg viewBox="0 0 300 220" aria-hidden>
      <g style={{ animation: 'rs-izq .9s cubic-bezier(.22,1,.36,1) both' }}>
        <path d="M58 118a52 52 0 0 1 104 0v8H58z" fill="#f2c318" /><rect x="50" y="122" width="120" height="12" rx="6" fill="#d9a90c" />
        <circle cx="110" cy="166" r="34" fill="rgba(255,255,255,.13)" /><text x="110" y="174" textAnchor="middle" fontFamily={FT} fontWeight="700" fontSize="24" fill="#fff">{yo}</text>
      </g>
      <g style={{ animation: 'rs-der .9s cubic-bezier(.22,1,.36,1) both' }}>
        <path d="M138 118a52 52 0 0 1 104 0v8H138z" fill="#ffffff" /><rect x="130" y="122" width="120" height="12" rx="6" fill="#cfd5de" />
        <circle cx="190" cy="166" r="34" fill="rgba(255,255,255,.13)" /><text x="190" y="174" textAnchor="middle" fontFamily={FT} fontWeight="700" fontSize="24" fill="#fff">{otro}</text>
      </g>
      <g style={{ transformOrigin: '150px 70px', animation: 'rs-latido 1.4s .9s ease-in-out infinite' }}>
        <circle cx="150" cy="70" r="22" fill="#c81e1e" /><text x="150" y="77" textAnchor="middle" fontFamily={FT} fontWeight="700" fontSize={juntos > 99 ? 16 : 18} fill="#fff">{juntos}</text>
      </g>
    </svg>
  );
}

/** Tú al centro y tus 3 compañeros con más llamados alrededor, unidos por líneas. */
export function IlusCompartidos({ yo, otros }: { yo: string; otros: Array<{ ini: string; juntos: number }> }) {
  const pos = [{ x: 150, y: 48, r: 34 }, { x: 52, y: 150, r: 27 }, { x: 248, y: 150, r: 27 }];
  return (
    <svg viewBox="0 0 300 240" aria-hidden>
      {otros.map((o, i) => (
        <line key={`l${i}`} x1="150" y1="178" x2={pos[i].x} y2={pos[i].y} stroke="rgba(127,214,255,.55)" strokeWidth={i ? 3 : 5} strokeDasharray="2 9" strokeLinecap="round"
          style={{ animation: `rs-titilar 2.4s ${i * 0.4}s ease-in-out infinite` }} />
      ))}
      {otros.map((o, i) => (
        <g key={`c${i}`} className="rs-fb" style={{ animation: `rs-pop .6s ${0.25 + i * 0.15}s both` }}>
          <circle cx={pos[i].x} cy={pos[i].y} r={pos[i].r} fill={i ? 'rgba(255,255,255,.14)' : '#7fd6ff'} />
          <text x={pos[i].x} y={pos[i].y + (i ? 7 : 9)} textAnchor="middle" fontFamily={FT} fontWeight="700" fontSize={i ? 20 : 26} fill={i ? '#fff' : '#062033'}>{o.ini}</text>
          <rect x={pos[i].x - 18} y={pos[i].y + pos[i].r - 6} width="36" height="18" rx="9" fill="#c81e1e" />
          <text x={pos[i].x} y={pos[i].y + pos[i].r + 7} textAnchor="middle" fontFamily={FT} fontWeight="700" fontSize="12" fill="#fff">{o.juntos}</text>
        </g>
      ))}
      <circle cx="150" cy="186" r="30" fill="#f2c318" />
      <text x="150" y="194" textAnchor="middle" fontFamily={FT} fontWeight="700" fontSize="22" fill="#1a1400">{yo}</text>
    </svg>
  );
}

export function Medalla({ i }: { i: Insignia }) {
  const icono = {
    noche: <path d="M40 24a14 14 0 1 0 10 22a12 12 0 0 1-10-22z" fill="#fff" />,
    listo: <path d="M32 18c6 8 12 12 12 22a12 12 0 0 1-24 0c0-6 4-8 5-12c3 4 4 5 6 5c0-6-1-10 1-15z" fill="#fff" />,
    maraton: <><circle cx="32" cy="36" r="13" fill="none" stroke="#fff" strokeWidth="4" /><path d="M32 36v-7M28 19h8" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></>,
    mando: <><path d="M20 40l4-16 8 8 8-8 4 16z" fill="#fff" /><rect x="20" y="42" width="24" height="4" rx="2" fill="#fff" /></>,
  }[i.id];
  return (
    <svg viewBox="0 0 64 64" aria-hidden>
      <path d="M32 3l24 10v18c0 15-11 25-24 30C19 56 8 46 8 31V13z" fill={i.color} />
      <path d="M32 9l19 8v14c0 12-9 20-19 24c-10-4-19-12-19-24V17z" fill="rgba(0,0,0,.18)" />
      <g transform="translate(0 -2)">{icono}</g>
    </svg>
  );
}
