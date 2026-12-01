import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as api from '@/api';
import { useToast } from '@/components/ui';

/** Recorte cuadrado centrado (igual que la app anterior): canvas de `lado` px, JPEG al 85 %. */
export function recortarCuadrado(archivo: Blob, lado = 320): Promise<Blob> {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = lado;
      canvas.getContext('2d')?.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, lado, lado);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo procesar la imagen.'))), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rechazar(new Error('El archivo no es una imagen válida.')); };
    img.src = url;
  });
}

/**
 * Cambio de foto de perfil: elegir archivo → recorte cuadrado → subir → `pd_set_foto_perfil`.
 * Devuelve el `<input>` oculto que hay que montar, la función para elegir y las fotos recién subidas (por clave).
 */
export function useCambiarFoto() {
  const qc = useQueryClient();
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const claveRef = useRef<string | null>(null);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [recientes, setRecientes] = useState<Record<string, string>>({});

  const elegir = (clave: string) => { claveRef.current = clave; ref.current?.click(); };
  const alElegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    const clave = claveRef.current;
    if (!archivo || !clave) return;
    setSubiendo(clave);
    try {
      const blob = await recortarCuadrado(archivo, 320);
      const nombre = `perfil-${clave.replace(/[^A-Za-z0-9_-]/g, '_')}-${Date.now()}.jpg`;
      const url = await api.subirFoto(nombre, new File([blob], nombre, { type: 'image/jpeg' }));
      await api.pdSetFotoPerfil(clave, url);
      setRecientes((r) => ({ ...r, [clave]: url }));
      toast.ok('Foto actualizada.');
      void qc.invalidateQueries({ queryKey: ['directorio'] });
      void qc.invalidateQueries({ queryKey: ['ranking'] });
    } catch (err) {
      toast.error('No se pudo actualizar la foto: ' + (err instanceof Error ? err.message : String(err)));
    } finally { setSubiendo(null); }
  };
  return { ref, elegir, alElegir, subiendo, recientes };
}
