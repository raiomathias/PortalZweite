import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as api from '@/api';
import { useConfirmar, useToast } from '@/components/ui';
import { msgError } from '../comunes';

export interface RefParte { id: number; codigo: string; es_prueba: boolean }

/** Acciones del Administrador de sistema sobre un parte: marcar prueba, eliminar y regenerar el PDF en Drive. */
export function useAccionesParte() {
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const [ocupado, setOcupado] = useState<null | 'prueba' | 'eliminar' | 'pdf'>(null);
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
      texto: 'Se eliminará definitivamente el parte junto con sus unidades, su asistencia y su vínculo con las guardias. También se quitará de la planilla de Google Sheets. Esta acción no se puede deshacer.',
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

  /** Genera el PDF oficial con los datos guardados y lo deja en Drive (`pd_payload_pdf` → generador → `pd_actualizar_pdf`). */
  const regenerarPdf = async (p: RefParte, sinConfirmar = false): Promise<boolean> => {
    if (!sinConfirmar && !(await confirmar({
      titulo: `¿Regenerar el PDF de ${nombre(p)}?`, accion: 'Regenerar PDF',
      texto: 'Se usarán los datos guardados del parte y el archivo quedará en Drive. Si tienes cambios sin guardar en el editor, guárdalos primero.',
    }))) return false;
    setOcupado('pdf');
    try {
      await api.generarYRegistrarPdf(p.id);
      toast.ok(`PDF de ${nombre(p)} generado y guardado en Drive.`);
      await refrescar();
      return true;
    } catch (e) { toast.error('No se pudo regenerar el PDF: ' + msgError(e)); void refrescar(); return false; } finally { setOcupado(null); }
  };

  return { ocupado, marcarPrueba, eliminar, regenerarPdf };
}
