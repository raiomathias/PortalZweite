import { useMemo } from 'react';
import { BarraFiltros, filtrarItems, ListaAgrupada, ordenarItems, SinCoincidencias, useInv } from './comunes';

/** Lista del inventario: buscador, filtros como chips e ítems agrupados por categoría. */
export default function Lista() {
  const { datos, filtros, abrir } = useInv();
  const f = filtros.lista;
  const items = useMemo(() => ordenarItems(filtrarItems(datos.inventario, f)), [datos.inventario, f]);
  return (
    <>
      <BarraFiltros clave="lista" />
      <ListaAgrupada items={items} reinicio={f} onItem={(it) => abrir(it.uid_inventario)}
        vacio={<SinCoincidencias clave="lista" texto="No hay materiales que coincidan con la búsqueda o los filtros." />} />
    </>
  );
}
