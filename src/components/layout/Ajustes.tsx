import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import * as api from '@/api';
import { Button, Field, Input, Segmented, Sheet, useToast } from '@/components/ui';
import { Escudo } from '@/illustrations';
import { useTema, type Tema } from '@/lib/hooks';

/** Ajustes (menú del avatar): cambio de contraseña, tema y «Acerca de». */
export function Ajustes({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const toast = useToast();
  const [tema, setTema] = useTema();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [err, setErr] = useState<{ actual?: string; nueva?: string; general?: string }>({});
  const m = useMutation({
    mutationFn: () => api.cambiarContrasena(actual, nueva),
    onSuccess: () => { toast.ok('Contraseña actualizada.'); setActual(''); setNueva(''); setErr({}); onCerrar(); },
    onError: (e: Error) => setErr({ general: e.message }),
  });
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    if (!actual) er.actual = 'Escribe tu contraseña actual.';
    if (!nueva) er.nueva = 'Escribe la contraseña nueva.';
    setErr(er);
    if (!Object.keys(er).length) m.mutate();
  };
  return (
    <Sheet abierto={abierto} onCerrar={onCerrar} titulo="Ajustes">
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-tinta2">Tema</span>
        <Segmented<Tema> etiqueta="Tema" valor={tema} onCambio={setTema} opciones={[{ valor: 'claro', texto: 'Claro' }, { valor: 'oscuro', texto: 'Oscuro' }, { valor: 'sistema', texto: 'Según el equipo' }]} />
      </div>
      <form onSubmit={enviar} className="flex flex-col gap-3 rounded-[14px] border border-linea p-3.5" noValidate>
        <h3 className="titulo text-[17px]">Cambiar contraseña</h3>
        <Field etiqueta="Contraseña actual" htmlFor="aj-actual" error={err.actual}><Input id="aj-actual" type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} invalido={!!err.actual} /></Field>
        <Field etiqueta="Contraseña nueva" htmlFor="aj-nueva" error={err.nueva}><Input id="aj-nueva" type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} invalido={!!err.nueva} /></Field>
        {err.general && <p role="alert" className="text-[12.5px] font-medium text-peligro">{err.general}</p>}
        <Button type="submit" cargando={m.isPending}>Actualizar contraseña</Button>
      </form>
      <div className="flex items-center gap-3 text-[12.5px] text-tinta2">
        <Escudo tam={48} />
        <div><b className="block text-tinta">Portal Zweite · v{__APP_VERSION__}</b>2ª Compañía de Bomberos «Germania» · Puerto Montt</div>
      </div>
    </Sheet>
  );
}
