import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CircleAlert, Eye, EyeOff, Lock } from 'lucide-react';
import { useSesion } from '@/auth/sesion';
import { Button, Field, Input, TRAZO } from '@/components/ui';
import { EscenaLogin, Escudo } from '@/illustrations';
import { cn } from '@/lib/formato';

export default function Login() {
  const { estado, ingresar } = useSesion();
  const nav = useNavigate();
  const loc = useLocation();
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [sacudir, setSacudir] = useState(0);
  useEffect(() => { document.title = 'Ingreso · Portal Zweite'; }, []);
  if (estado === 'dentro') return <Navigate to={(loc.state as { desde?: string } | null)?.desde || '/'} replace />;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuario.trim() || !clave) { setError('Escribe tu clave de voluntario y tu contraseña.'); setSacudir((n) => n + 1); return; }
    setCargando(true); setError(null);
    try { await ingresar(usuario, clave); nav((loc.state as { desde?: string } | null)?.desde || '/', { replace: true }); }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo ingresar.'); setSacudir((n) => n + 1); }
    finally { setCargando(false); }
  };
  return (
    <div className="relative flex min-h-full flex-col items-center justify-center gap-4 overflow-hidden bg-gradient-to-br from-azul-900 to-azul-700 px-5 pt-8 pb-[150px]">
      <EscenaLogin className="pointer-events-none absolute inset-x-0 bottom-0 h-[220px] w-full" />
      <form key={sacudir} onSubmit={enviar} noValidate className={cn('relative flex w-full max-w-[360px] flex-col gap-3.5 rounded-[20px] bg-surf px-5 py-[22px] shadow-[0_20px_50px_rgba(0,0,0,.3)]', sacudir > 0 && error && 'pz-sacudir')}>
        <div className="flex items-center gap-3">
          <Escudo tam={64} />
          <div><h1 className="titulo text-[26px] leading-none">Portal Zweite</h1><p className="mt-1 text-[12.5px] text-tinta2">2ª Compañía · Germania</p></div>
        </div>
        <Field etiqueta="Clave de voluntario" htmlFor="l-usuario"><Input id="l-usuario" autoComplete="username" autoCapitalize="none" value={usuario} onChange={(e) => setUsuario(e.target.value)} /></Field>
        <Field etiqueta="Contraseña" htmlFor="l-clave">
          <div className="relative">
            <Lock size={18} strokeWidth={TRAZO} className="pointer-events-none absolute top-[14px] left-3 text-tinta3" />
            <Input id="l-clave" type={ver ? 'text' : 'password'} autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} className="px-10" invalido={!!error} />
            <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} className="absolute top-px right-px grid size-11 place-items-center rounded-[10px] text-tinta2">{ver ? <EyeOff size={19} strokeWidth={TRAZO} /> : <Eye size={19} strokeWidth={TRAZO} />}</button>
          </div>
        </Field>
        {error && <p role="alert" className="flex items-start gap-1.5 text-[12.5px] font-medium text-peligro"><CircleAlert size={15} strokeWidth={TRAZO} className="mt-0.5 shrink-0" />{error}</p>}
        <Button type="submit" bloque cargando={cargando}>{cargando ? 'Validando…' : 'Ingresar'}</Button>
      </form>
      <p className="relative max-w-[360px] text-center text-[12.5px] text-[#DCE9F8]">¿Primera vez o no tienes contraseña? Pide tu invitación personal al administrador: con ella creas tu propia contraseña.</p>
      <p className="relative text-center text-[11.5px] text-[#DCE9F8]">2ª Compañía de Bomberos «Germania» · Puerto Montt</p>
    </div>
  );
}
