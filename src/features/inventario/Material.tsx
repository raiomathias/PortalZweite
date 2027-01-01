import { useNavigate } from 'react-router-dom';
import { List, Map as MapIcon, Plus } from 'lucide-react';
import { Button, Segmented, TRAZO } from '@/components/ui';
import Lista from './Lista';
import Mapa from './Mapa';
import { I, useInv } from './comunes';

const IS = { size: 16, strokeWidth: TRAZO };

/** Material: el mismo inventario en el mapa del carro o en una lista. */
export default function Material({ vista }: { vista: 'mapa' | 'lista' }) {
  const { permisos, agregarEn } = useInv();
  const nav = useNavigate();
  return (
    <>
      <div className="flex items-center gap-2">
        <Segmented etiqueta="Ver el material en" valor={vista} onCambio={(v) => nav(`/inventario/${v}`, { replace: true })} className="min-w-0 flex-1 sm:max-w-[320px]"
          opciones={[{ valor: 'mapa', texto: 'Mapa', icono: <MapIcon {...IS} /> }, { valor: 'lista', texto: 'Lista', icono: <List {...IS} /> }]} />
        {permisos.puede_agregar_eliminar_material && <Button tam="sm" className="h-11 sm:ml-auto lg:h-9" icono={<Plus {...I} />} onClick={() => agregarEn()}>Agregar</Button>}
      </div>
      {vista === 'mapa' ? <Mapa /> : <Lista />}
    </>
  );
}
