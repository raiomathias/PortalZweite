import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as api from '@/api';
import { useConfirmar, useToast } from '@/components/ui';
import { msgError } from '../comunes';

export interface RefParte { id: number; codigo: string; es_prueba: boolean }

/** Acciones del Administrador de sistema sobre un parte: marcar prueba y eliminar. */
export function useAccionesParte() {
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const [ocupado, setOcupado] = useState<null | 'prueba' | 'eliminar'>(null);
  const refrescar = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['admin'] }), qc.invalidateQueries({ queryKey: ['ranking'] }), qc.invalidateQueries({ queryKey: ['perfil'] }), qc.invalidateQueries({ queryKey: ['emergencias-dia'] }),
  ]);
  const nombre = (p: RefParte) => p.codigo || `Parte #${p.id}`;

  /** Devuelve el nuevo valor, o null si falló. */
  const marcarPrueba = async (p: RefParte): Promise<boolean | null> => {
    const valor = !p.es_prueba;
    setOcupado('prueba');
    try {
      await api.pdAdminMarcarPrueba(p.id, valor);
      toast.ok(valor ? `${nombre(p)} quedó marcado como parte de prueba.` : `${nombre(p)} quedó marcado como parte real.`);
      await refrescar();
      return valor;
    } catch (e) { toast.error(msgError(e)); return null; } finally { setOcupado(null); }
  };

  const eliminar = async (p: RefParte): Promise<boolean> => {
    const ok = await confirmar({
      titulo: `¿Eliminar ${nombre(p)}?`, accion: 'Eliminar definitivamente', destructivo: true,
      texto: 'Se eliminará definitivamente el parte junto con sus unidades, su asistencia y su vínculo con las guardias. Esta acción no se puede deshacer.',
    });
    if (!ok) return false;
    setOcupado('eliminar');
    try {
      const r = (await api.pdAdminEliminarParte(p.id)) as { ok?: boolean } | null;
      if (!api.ES_MOCK && (!r || r.ok !== true)) throw new Error('La base de datos no confirmó la eliminación.');
      toast.ok(`${nombre(p)} eliminado.`);
      await refrescar();
      return true;
    } catch (e) { toast.error('No se pudo eliminar: ' + msgError(e)); return false; } finally { setOcupado(null); }
  };

  return { ocupado, marcarPrueba, eliminar };
}
