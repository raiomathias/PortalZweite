/** Ilustraciones propias (SVG en línea): dos azules y un toque dorado; toman los colores del tema. */
import { cn } from '@/lib/formato';
import escudoUrl from './escudo.webp';

/** Escudo oficial de la 2ª Compañía: es el logo de la app (decisión de Matías). */
export function Escudo({ tam = 40, className }: { tam?: number; className?: string }) {
  return <img src={escudoUrl} alt="Escudo de la 2ª Compañía de Bomberos Germania" style={{ height: tam, width: 'auto' }} className={cn('shrink-0', className)} />;
}

/** Login: carro bomba con los volcanes y el seno de Reloncaví. */
export function EscenaLogin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 800 220" aria-hidden className={className} preserveAspectRatio="xMidYMax slice">
      <path d="M0 150 L120 96 L160 118 L300 40 L318 52 L332 44 L470 140 L560 92 L600 110 L660 80 L800 150 V220 H0Z" fill="#0F3A70" />
      <path d="M286 50 L300 40 L318 52 L332 44 L346 56 L322 62 L308 56Z" fill="#E4EFFC" opacity=".85" />
      <path d="M0 168 Q200 150 400 166 T800 160 V220 H0Z" fill="#0B2A52" />
      <g transform="translate(274 132)">
        <rect x="60" y="6" width="190" height="52" rx="6" fill="#2F7DD1" /><path d="M0 58 V30 Q0 22 8 20 L30 6 H60 V58Z" fill="#93BFEE" /><path d="M12 26 L32 12 H52 V30 H12Z" fill="#0B2A52" />
        {[72, 116, 160, 204].map((x) => <rect key={x} x={x} y="16" width={x === 204 ? 36 : 38} height="34" rx="3" fill="#14508F" />)}
        <rect x="64" y="-4" width="150" height="6" rx="3" fill="#93BFEE" /><path d="M74 -4v6M94 -4v6M114 -4v6M134 -4v6M154 -4v6M174 -4v6M194 -4v6" stroke="#0B2A52" strokeWidth="2" />
        <rect x="20" y="-2" width="16" height="8" rx="3" fill="#F2C318" /><rect x="0" y="54" width="252" height="6" rx="2" fill="#F2C318" />
        <circle cx="44" cy="62" r="15" fill="#071A33" /><circle cx="44" cy="62" r="6" fill="#93BFEE" /><circle cx="206" cy="62" r="15" fill="#071A33" /><circle cx="206" cy="62" r="6" fill="#93BFEE" />
      </g>
      <path d="M0 208 H800 V220 H0Z" fill="#071A33" />
    </svg>
  );
}

/** Parte o guardia guardada: casco con check que se dibuja. */
export function CascoCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 170 130" aria-hidden className={cn('w-[170px]', className)}>
      <style>{'@keyframes pz-trazo{from{stroke-dashoffset:60}}'}</style>
      <ellipse cx="85" cy="118" rx="56" ry="6" fill="var(--pz-pri-soft)" />
      <path d="M34 92 C34 52 56 30 85 30 C114 30 136 52 136 92Z" fill="#2F7DD1" /><path d="M78 30 h14 v62 h-14z" fill="#14508F" />
      <path d="M22 92 h126 a6 6 0 0 1 0 12 h-126 a6 6 0 0 1 0 -12z" fill="#14508F" /><path d="M73 22 h24 l-4 12 h-16z" fill="#F2C318" />
      <circle cx="128" cy="40" r="22" fill="var(--pz-exito)" />
      <path d="M117 40 l8 8 l15 -16" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60" style={{ animation: 'pz-trazo .6s .25s ease-out backwards' }} />
    </svg>
  );
}

export type TipoVacio = 'inventario' | 'partes' | 'busqueda' | 'guardias' | 'error';
const DIBUJOS: Record<TipoVacio, JSX.Element> = {
  inventario: <><rect x="34" y="34" width="82" height="62" rx="8" fill="#93BFEE" /><rect x="34" y="34" width="82" height="20" rx="8" fill="#2F7DD1" /><rect x="62" y="48" width="26" height="12" rx="4" fill="#F2C318" /><path d="M52 76h46" stroke="#14508F" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 8" /></>,
  partes: <><rect x="42" y="22" width="66" height="78" rx="8" fill="#93BFEE" /><rect x="60" y="16" width="30" height="14" rx="5" fill="#14508F" /><path d="M54 48h42M54 62h42M54 76h24" stroke="#2F7DD1" strokeWidth="4" strokeLinecap="round" /><circle cx="104" cy="88" r="13" fill="#F2C318" /><path d="M98 88h12" stroke="#0B2A52" strokeWidth="3" strokeLinecap="round" /></>,
  busqueda: <><circle cx="68" cy="56" r="28" fill="#93BFEE" /><circle cx="68" cy="56" r="18" fill="var(--pz-surf)" /><path d="M90 78 l20 20" stroke="#14508F" strokeWidth="9" strokeLinecap="round" /><path d="M61 56h14" stroke="#F2C318" strokeWidth="4" strokeLinecap="round" /></>,
  guardias: <><rect x="28" y="58" width="94" height="30" rx="6" fill="#2F7DD1" /><rect x="28" y="44" width="34" height="22" rx="6" fill="#93BFEE" /><path d="M28 88v12M122 88v12" stroke="#14508F" strokeWidth="6" strokeLinecap="round" /><path d="M104 20 a12 12 0 1 0 12 14 a9 9 0 0 1 -12 -14z" fill="#F2C318" /></>,
  error: <><path d="M30 78 a45 45 0 0 1 90 0" fill="none" stroke="#93BFEE" strokeWidth="8" strokeLinecap="round" /><path d="M48 84 a27 27 0 0 1 54 0" fill="none" stroke="#2F7DD1" strokeWidth="8" strokeLinecap="round" /><circle cx="75" cy="88" r="7" fill="#14508F" /><path d="M36 30 L114 100" stroke="#F2C318" strokeWidth="6" strokeLinecap="round" /></>,
};
export function IlustracionVacio({ tipo, className }: { tipo: TipoVacio; className?: string }) {
  return <svg viewBox="0 0 150 114" aria-hidden className={cn('w-[150px]', className)}><ellipse cx="75" cy="104" rx="52" ry="6" fill="var(--pz-pri-soft)" />{DIBUJOS[tipo]}</svg>;
}

/** Confeti azul y dorado, sutil y una sola vez. Colócalo dentro de un contenedor `relative`. */
export function Confeti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
      <style>{'@keyframes pz-confeti{0%{opacity:1;transform:translate(0,0) rotate(0)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) rotate(var(--r))}}'}</style>
      {Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2, d = 70 + ((i * 37) % 60);
        return <i key={i} className="absolute top-[70px] left-1/2 h-3 w-2 rounded-[2px] opacity-0" style={{ background: i % 3 ? '#2F7DD1' : '#F2C318', animation: 'pz-confeti 1.3s .35s ease-out', ['--dx' as string]: `${Math.round(Math.cos(a) * d)}px`, ['--dy' as string]: `${Math.round(Math.sin(a) * d * 0.7 - 10)}px`, ['--r' as string]: `${(i * 67) % 360}deg` }} />;
      })}
    </div>
  );
}
