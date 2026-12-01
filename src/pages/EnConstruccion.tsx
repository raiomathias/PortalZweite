import { Pagina } from '@/components/layout/Pagina';
import { EmptyState } from '@/components/ui';
export default function EnConstruccion({ titulo }: { titulo: string }) {
  return <Pagina titulo={titulo} atras="/"><EmptyState tipo="inventario" titulo="Pantalla en construcción" texto="Esta sección se está migrando al diseño nuevo." /></Pagina>;
}
