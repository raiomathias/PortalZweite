import { useMemo } from 'react';
import { BotonExcel } from '@/components/ui';
import { hoyISO } from '@/lib/fechas';
import { plural } from '@/lib/formato';
import { BarraFiltros, COLUMNAS_ITEM_EXCEL, filaItemExcel, filtrarItems, ListaAgrupada, ordenarItems, SinCoincidencias, useInv } from './comunes';

/** Lista del inventario: buscador, filtros como chips e ítems agrupados por categoría. */
export default function Lista() {
  const { datos, filtros, abrir } = useInv();
  const f = filtros.lista;
  const items = useMemo(() => ordenarItems(filtrarItems(datos.inventario, f)), [datos.inventario, f]);
  return (
    <>
      <BarraFiltros clave="lista" />
      {items.length > 0 && (
        <div className="flex items-center gap-2">
          <p className="flex-1 text-[12.5px] text-tinta2" role="status">{plural(items.length, 'material', 'materiales')}</p>
          <BotonExcel archivo={`inventario_${f.maquina || 'todas'}_${hoyISO()}`} hoja="Inventario" columnas={COLUMNAS_ITEM_EXCEL} filas={() => items.map(filaItemExcel)} />
        </div>
      )}
      <ListaAgrupada items={items} reinicio={f} onItem={(it) => abrir(it.uid_inventario)}
        vacio={<SinCoincidencias clave="lista" texto="No hay materiales que coincidan con la búsqueda o los filtros." />} />
    </>
  );
}
