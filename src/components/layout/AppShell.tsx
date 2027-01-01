import { useCallback, useState, type ReactNode } from 'react';
import { AtrapaErrores } from './AtrapaErrores';
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { DropdownMenu } from 'radix-ui';
import { motion } from 'motion/react';
import { BedDouble, ChevronLeft, House, Info, KeyRound, LogOut, Monitor, Moon, Package, ShieldCheck, Siren, Sun, User } from 'lucide-react';
import { useSesion, useDirectorio } from '@/auth/sesion';
import { Avatar, BannerSinConexion, Segmented, TRAZO, useConfirmar } from '@/components/ui';
import { Escudo } from '@/illustrations';
import { cn, nombreCorto } from '@/lib/formato';
import { useEsEscritorio, useMovimientoReducido, useTema, type Tema } from '@/lib/hooks';
import { MetaCtx, type MetaPagina } from './Pagina';
import { Ajustes } from './Ajustes';

const I = { size: 20, strokeWidth: TRAZO };
type Destino = { a: string; texto: string; icono: ReactNode; base: string };
const DESTINOS: Destino[] = [
  { a: '/', texto: 'Inicio', icono: <House {...I} />, base: '/' },
  { a: '/guardia', texto: 'Guardia', icono: <BedDouble {...I} />, base: '/guardia' },
  { a: '/inventario', texto: 'Inventario', icono: <Package {...I} />, base: '/inventario' },
  { a: '/perfil', texto: 'Perfil', icono: <User {...I} />, base: '/perfil' },
];
const PANEL: Destino = { a: '/admin', texto: 'Panel', icono: <ShieldCheck {...I} />, base: '/admin' };
const activo = (ruta: string, base: string) => (base === '/' ? ruta === '/' : ruta.startsWith(base));

export function AppShell() {
  const { sesion, tieneAdmin, salir } = useSesion();
  const { fotoDe } = useDirectorio();
  const loc = useLocation();
  const nav = useNavigate();
  const tipoNav = useNavigationType();
  const esc = useEsEscritorio();
  const reducido = useMovimientoReducido();
  const confirmar = useConfirmar();
  const [tema, setTema] = useTema();
  const [meta, setMeta0] = useState<MetaPagina>({ titulo: 'Portal Zweite' });
  const setMeta = useCallback((m: MetaPagina) => setMeta0((p) => (p.titulo === m.titulo && p.atras === m.atras && p.sinNav === m.sinNav ? p : m)), []);
  const [ajustes, setAjustes] = useState(false);
  if (!sesion) return null;
  const foto = fotoDe(sesion.usuario);
  const seccion = '/' + (loc.pathname.split('/')[1] || '');
  const navVisible = !esc && !meta.sinNav;
  // Celular: quien usa el Panel admin lo tiene abajo en lugar de Perfil, que queda en el menú de la foto y en Inicio.
  const abajo = tieneAdmin ? [...DESTINOS.slice(0, 3), PANEL] : DESTINOS;

  const cerrarSesion = async () => { if (await confirmar({ titulo: '¿Cerrar sesión?', texto: 'Tendrás que ingresar de nuevo con tu clave y contraseña.', accion: 'Cerrar sesión' })) { await salir(); nav('/ingreso', { replace: true }); } };
  const volver = () => { if (tipoNav !== 'POP' && window.history.length > 1 && loc.key !== 'default') nav(-1); else nav(meta.atras || '/'); };

  const menuCuenta = (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-surf2" aria-label="Cuenta y ajustes">
        <Avatar nombre={sesion.nombre} clave={sesion.usuario} foto={foto} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 flex w-[280px] flex-col gap-0.5 rounded-[14px] border border-linea bg-surf p-2 sombra">
          <div className="flex items-center gap-2.5 px-2.5 pt-2 pb-2.5">
            <Avatar nombre={sesion.nombre} clave={sesion.usuario} foto={foto} tam="lg" />
            <div className="min-w-0"><b className="block">{sesion.nombre}</b><span className="text-[12.5px] text-tinta2">{sesion.permisos} · clave {sesion.usuario}</span></div>
          </div>
          <Segmented<Tema> etiqueta="Tema" valor={tema} onCambio={setTema} className="mx-1 mb-1.5" opciones={[
            { valor: 'claro', texto: 'Claro', icono: <Sun size={15} strokeWidth={TRAZO} /> }, { valor: 'oscuro', texto: 'Oscuro', icono: <Moon size={15} strokeWidth={TRAZO} /> }, { valor: 'sistema', texto: 'Auto', icono: <Monitor size={15} strokeWidth={TRAZO} /> }]} />
          {!esc && tieneAdmin && <DropdownMenu.Item asChild><Link to="/perfil" className="flex h-11 items-center gap-2.5 rounded-[10px] px-2.5 font-medium text-inherit no-underline outline-none data-[highlighted]:bg-surf2"><User {...I} />Mi perfil</Link></DropdownMenu.Item>}
          <ItemMenu onSelect={() => setAjustes(true)} icono={<KeyRound {...I} />}>Ajustes y contraseña</ItemMenu>
          <ItemMenu onSelect={() => setAjustes(true)} icono={<Info {...I} />}>Acerca de · v{__APP_VERSION__}</ItemMenu>
          <ItemMenu onSelect={cerrarSesion} icono={<LogOut {...I} />} className="text-peligro">Cerrar sesión</ItemMenu>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );

  return (
    <MetaCtx.Provider value={setMeta}>
      <div className="flex min-h-full" style={{ ['--pz-nav-h' as string]: navVisible ? 'calc(62px + env(safe-area-inset-bottom))' : '0px' }}>
        <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-lg focus:bg-surf focus:px-3 focus:py-2">Saltar al contenido</a>
        {esc && (
          <aside className="no-imprimir fixed inset-y-0 left-0 z-30 flex w-[232px] flex-col gap-1 bg-lateral px-3 pt-[18px] pb-3 text-white">
            <Link to="/" className="flex items-center gap-2.5 px-2 pb-[18px] no-underline"><Escudo tam={44} /><span className="titulo text-[20px] leading-none">Portal Zweite<small className="mt-1 block font-sans text-[11px] font-normal tracking-normal text-[#A9C3E4]">2ª Compañía · Germania</small></span></Link>
            <Link to="/emergencia" className="mt-1 mb-2.5 flex h-[42px] items-center gap-2.5 rounded-[10px] bg-rojo-600 px-2.5 font-semibold no-underline hover:brightness-110"><Siren {...I} />Registrar emergencia</Link>
            {[...DESTINOS.map((d) => ({ ...d, texto: d.texto === 'Perfil' ? 'Mi perfil' : d.texto })), ...(tieneAdmin ? [{ ...PANEL, texto: 'Panel admin' }] : [])].map((d) => (
              <Link key={d.a} to={d.a} aria-current={activo(loc.pathname, d.base) ? 'page' : undefined}
                className={cn('flex h-[42px] items-center gap-2.5 rounded-[10px] px-2.5 font-medium no-underline', activo(loc.pathname, d.base) ? 'bg-white/15 text-white' : 'text-[#D6E4F5] hover:bg-white/10')}>{d.icono}{d.texto}</Link>
            ))}
            <div className="mt-auto flex items-center gap-2.5 border-t border-white/10 px-2 pt-2.5 text-xs text-[#A9C3E4]">
              <Avatar nombre={sesion.nombre} clave={sesion.usuario} foto={foto} />
              <div className="min-w-0"><b className="block truncate text-[13px] text-white">{nombreCorto(sesion.nombre)}</b>{sesion.permisos} · v{__APP_VERSION__}</div>
            </div>
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col lg:pl-[232px]">
          <header className="no-imprimir sticky top-0 z-20 flex h-14 shrink-0 items-center gap-1.5 border-b border-linea bg-surf pr-2 pl-1.5 pt-[env(safe-area-inset-top)] lg:pr-5 lg:pl-3.5">
            {meta.atras != null && !esc
              ? <button type="button" onClick={volver} aria-label="Volver" className="grid size-11 place-items-center rounded-xl text-tinta2 hover:bg-surf2"><ChevronLeft {...I} /></button>
              : !esc && <span className="flex pl-1.5"><Escudo tam={32} /></span>}
            <h1 className="titulo min-w-0 flex-1 truncate pl-2.5 text-[20px]">{meta.titulo}</h1>
            {menuCuenta}
          </header>
          <BannerSinConexion />
          <main id="contenido" className="flex-1 pb-[var(--pz-nav-h)]">
            <motion.div key={seccion} initial={reducido ? false : esc ? { opacity: 0, y: 8 } : { opacity: 0, x: tipoNav === 'POP' ? -36 : 36 }} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
              <AtrapaErrores clave={loc.pathname}><Outlet /></AtrapaErrores>
            </motion.div>
          </main>
        </div>
        {navVisible && (
          <nav aria-label="Principal" className="no-imprimir fixed inset-x-0 bottom-0 z-30 grid grid-cols-[1fr_1fr_76px_1fr_1fr] border-t border-linea bg-surf px-1 pt-1 pb-[max(6px,env(safe-area-inset-bottom))]">
            {abajo.slice(0, 2).map((d) => <ItemNav key={d.a} d={d} ruta={loc.pathname} />)}
            <Link to="/emergencia" className="-mt-[22px] flex flex-col items-center gap-0.5 text-[11px] font-semibold text-peligro no-underline">
              <span className="grid size-[54px] place-items-center rounded-full border-[3px] border-surf bg-rojo-600 text-white shadow-[0_4px_12px_rgba(200,30,30,.4)]"><Siren size={26} strokeWidth={TRAZO} /></span>Emergencia
            </Link>
            {abajo.slice(2).map((d) => <ItemNav key={d.a} d={d} ruta={loc.pathname} />)}
          </nav>
        )}
      </div>
      <Ajustes abierto={ajustes} onCerrar={() => setAjustes(false)} />
    </MetaCtx.Provider>
  );
}

function ItemNav({ d, ruta }: { d: Destino; ruta: string }) {
  const on = activo(ruta, d.base);
  return <NavLink to={d.a} aria-current={on ? 'page' : undefined} className={cn('flex min-h-12 flex-col items-center gap-0.5 rounded-[10px] py-1.5 text-[11px] font-medium no-underline', on ? 'text-pri' : 'text-tinta3')}>{d.icono}{d.texto}</NavLink>;
}
function ItemMenu({ children, icono, onSelect, className }: { children: ReactNode; icono: ReactNode; onSelect: () => void; className?: string }) {
  return <DropdownMenu.Item onSelect={onSelect} className={cn('flex h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 font-medium outline-none data-[highlighted]:bg-surf2', className)}>{icono}{children}</DropdownMenu.Item>;
}
