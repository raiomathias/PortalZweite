import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, CircleAlert, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Aviso, Button, Field, Input, Skeleton, TRAZO, useToast } from '@/components/ui';
import { EscenaLogin, Escudo } from '@/illustrations';
import { fFecha } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { reglasContrasena } from '@/lib/invitaciones';

/** #/activar/:codigo · La persona crea su propia contraseña con su invitación personal y queda dentro de la app. */
export default function Activar() {
  const { codigo = '' } = useParams();
  const { sesion, entrarConToken } = useSesion();
  const nav = useNavigate();
  const toast = useToast();
  const info = useQuery({ queryKey: ['invitacion', codigo], queryFn: () => api.pdInvitacionInfo(codigo), retry: false, gcTime: 0, refetchOnMount: 'always' });
  const [clave, setClave] = useState(''), [repite, setRepite] = useState(''), [ver, setVer] = useState(false);
  const [error, setError] = useState<string | null>(null), [enviando, setEnviando] = useState(false), [intento, setIntento] = useState(false);
  useEffect(() => { document.title = 'Activar cuenta · Portal Zweite'; }, []);

  const reglas = info.data ? reglasContrasena(clave, info.data.nombre, info.data.usuario) : [];
  const coincide = !!repite && clave === repite;
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setIntento(true); setError(null);
    if (!info.data || reglas.some((r) => !r.ok) || !coincide) return;
    setEnviando(true);
    try {
      const r = await api.pdActivarCuenta(codigo, clave);
      await entrarConToken(r.token);
      toast.ok(`Listo, ${r.nombre.split(' ')[0]}. Tu contraseña quedó guardada.`);
      nav('/', { replace: true });
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo activar la cuenta.'); }
    finally { setEnviando(false); }
  };

  return (
    <div className="relative flex min-h-full flex-col items-center justify-center gap-4 overflow-hidden bg-gradient-to-br from-azul-900 to-azul-700 px-5 pt-8 pb-[150px]">
      <EscenaLogin className="pointer-events-none absolute inset-x-0 bottom-0 h-[220px] w-full" />
      <div className="relative flex w-full max-w-[380px] flex-col gap-3.5 rounded-[20px] bg-surf px-5 py-[22px] shadow-[0_20px_50px_rgba(0,0,0,.3)]">
        <div className="flex items-center gap-3"><Escudo tam={56} /><div><h1 className="titulo text-[24px] leading-none">Activa tu cuenta</h1><p className="mt-1 text-[12.5px] text-tinta2">Portal Zweite · 2ª Compañía</p></div></div>
        {info.isPending ? <div className="flex flex-col gap-2" aria-busy><Skeleton className="h-5 w-3/4" /><Skeleton className="h-[46px]" /><Skeleton className="h-[46px]" /></div>
          : info.isError ? (
            <>
              <Aviso tono="peligro" titulo="Esta invitación no sirve">{info.error instanceof Error ? info.error.message : 'Pide una nueva al administrador.'}</Aviso>
              <Link to="/ingreso" className="text-center text-[13.5px] font-semibold text-pri">Ir al ingreso</Link>
            </>
          ) : (
            <form onSubmit={enviar} noValidate className="flex flex-col gap-3.5">
              <p className="text-[14px]">Hola, <b>{info.data.nombre}</b> (clave {info.data.usuario}). Crea tu contraseña personal: solo tú la conocerás.</p>
              {sesion && sesion.usuario !== info.data.usuario && <Aviso tono="info">En este equipo hay una sesión abierta de {sesion.nombre}. Al activar, se cambiará a tu cuenta.</Aviso>}
              <Field etiqueta="Contraseña nueva" htmlFor="ac-clave">
                <div className="relative">
                  <KeyRound size={18} strokeWidth={TRAZO} className="pointer-events-none absolute top-[14px] left-3 text-tinta3" />
                  <Input id="ac-clave" type={ver ? 'text' : 'password'} autoComplete="new-password" value={clave} onChange={(e) => setClave(e.target.value)} className="px-10" invalido={intento && reglas.some((r) => !r.ok)} />
                  <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} className="absolute top-px right-px grid size-11 place-items-center rounded-[10px] text-tinta2">{ver ? <EyeOff size={19} strokeWidth={TRAZO} /> : <Eye size={19} strokeWidth={TRAZO} />}</button>
                </div>
              </Field>
              <ul className="flex flex-col gap-1 text-[12.5px]" aria-live="polite">
                {reglas.map((r) => <li key={r.texto} className={cn('flex items-start gap-1.5', r.ok ? 'text-exito' : intento ? 'text-peligro' : 'text-tinta3')}>{r.ok ? <Check size={15} strokeWidth={2.4} className="mt-px shrink-0" /> : <X size={15} strokeWidth={2.2} className="mt-px shrink-0" />}{r.texto}</li>)}
              </ul>
              <Field etiqueta="Repite la contraseña" htmlFor="ac-repite" error={intento && !coincide ? 'Las contraseñas no coinciden.' : null}>
                <Input id="ac-repite" type={ver ? 'text' : 'password'} autoComplete="new-password" value={repite} onChange={(e) => setRepite(e.target.value)} invalido={intento && !coincide} />
              </Field>
              {error && <p role="alert" className="flex items-start gap-1.5 text-[12.5px] font-medium text-peligro"><CircleAlert size={15} strokeWidth={TRAZO} className="mt-0.5 shrink-0" />{error}</p>}
              <Button type="submit" bloque cargando={enviando}>{enviando ? 'Guardando…' : 'Guardar y entrar'}</Button>
              <p className="text-center text-[12px] text-tinta3">La invitación sirve una sola vez y vence el {fFecha(info.data.expira_en)}. Al activarla se cierran las sesiones abiertas de tu cuenta en otros equipos.</p>
            </form>
          )}
      </div>
    </div>
  );
}
