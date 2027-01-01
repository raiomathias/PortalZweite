import { useNavigate } from 'react-router-dom';
import { useSesion } from '@/auth/sesion';
import { useConfirmar } from '@/components/ui';
import { borrarBorrador, leerBorrador } from '@/features/emergencia/modelo';
import { borradoresGuardia, borrarBorradoresGuardia } from '@/lib/borradorGuardia';
import { fFecha } from '@/lib/fechas';

/**
 * Cierra la sesión y lleva al ingreso. Si hay un parte o una guardia sin terminar, pregunta si se guardan en este equipo o
 * se borran. Sin nada pendiente solo pregunta con `confirmarSiempre`. Devuelve false si se cancela.
 */
export function useCerrarSesion() {
  const { sesion, salir } = useSesion();
  const confirmar = useConfirmar();
  const nav = useNavigate();
  return async (confirmarSiempre: boolean): Promise<boolean> => {
    const usuario = sesion?.usuario ?? '', parte = leerBorrador(usuario), guardias = borradoresGuardia(usuario);
    const pendientes = [parte && 'un parte de emergencia', ...guardias.map((g) => `la guardia ${g.tipo.toLowerCase()} del ${fFecha(g.fecha)}`)].filter(Boolean);
    let borrar = false;
    if (pendientes.length) {
      const ok = await confirmar({
        titulo: 'Tienes algo sin terminar', texto: `Sin enviar: ${pendientes.join(', ')}. Si lo guardas, queda en este equipo y el portal solo te lo muestra a ti al volver a entrar. En un equipo compartido conviene borrarlo.`,
        accion: 'Guardar aquí y cerrar', alternativa: { texto: 'Borrar y cerrar', alElegir: () => { borrar = true; } },
      });
      if (!ok) return false;
    } else if (confirmarSiempre && !(await confirmar({ titulo: '¿Cerrar sesión?', texto: 'Tendrás que ingresar de nuevo con tu clave y contraseña.', accion: 'Cerrar sesión' }))) return false;
    if (borrar) { borrarBorrador(usuario); borrarBorradoresGuardia(usuario); }
    await salir();
    nav('/ingreso', { replace: true });
    return true;
  };
}
