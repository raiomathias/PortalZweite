import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Pagina, Titulo } from '@/components/layout/Pagina';
import { Aviso, Avatar, Badge, Barra, Buscador, Button, Card, Chip, DataTable, EmptyState, ErrorState, FechaInput, Field, HoraInput, Input, KPI, Kpis, Kv, ListaSkeleton, Marca, PersonaChip, PersonaPicker, Punto, Segmented, Select, SelectorNumero, Sheet, Switch, Textarea, useConfirmar, useToast } from '@/components/ui';
import { CascoCheck, Escudo, IlustracionVacio } from '@/illustrations';
import type { Persona } from '@/api/types';
import { colorMaquina } from '@/lib/formato';
import { useTema } from '@/lib/hooks';

const PERSONAS: Persona[] = [{ clave: '225', nombre: 'Matías Schwerter Paredes' }, { clave: '226', nombre: 'Felipe Andrade Gallardo' }, { clave: '231', nombre: 'Ignacio Grob Muñoz' }];
const Sec = ({ t, children }: { t: string; children: React.ReactNode }) => <Card className="flex flex-col gap-3"><h3 className="titulo text-[17px]">{t}</h3>{children}</Card>;

/** #/_ui · Muestrario del sistema de diseño en claro y oscuro. */
export default function Muestrario() {
  const toast = useToast(); const confirmar = useConfirmar();
  const [tema, setTema] = useTema();
  const [seg, setSeg] = useState('a'); const [sw, setSw] = useState(true); const [hoja, setHoja] = useState(false);
  const [fecha, setFecha] = useState('2026-11-27'); const [hora, setHora] = useState('15:42'); const [q, setQ] = useState('');
  const [p, setP] = useState<Persona | null>(PERSONAS[0]); const [pieza, setPieza] = useState('2');
  return (
    <Pagina titulo="Sistema de diseño" atras="/">
      <Titulo detalle="Todos los componentes de components/ui. Cambia el tema para revisarlos en claro y oscuro.">Muestrario</Titulo>
      <Segmented etiqueta="Tema" valor={tema} onCambio={setTema} opciones={[{ valor: 'claro', texto: 'Claro' }, { valor: 'oscuro', texto: 'Oscuro' }, { valor: 'sistema', texto: 'Según el equipo' }]} />
      <div className="grid gap-3 lg:grid-cols-2">
        <Sec t="Botones">
          <div className="flex flex-wrap gap-2"><Button>Primario</Button><Button variante="secundario">Secundario</Button><Button variante="fantasma">Fantasma</Button><Button variante="peligro" icono={<Trash2 size={18} />}>Eliminar</Button><Button cargando>Guardando</Button><Button tam="sm" icono={<Plus size={16} />}>Pequeño</Button></div>
        </Sec>
        <Sec t="Insignias y chips">
          <div className="flex flex-wrap gap-2"><Badge>Neutro</Badge><Badge tono="exito">Operativo</Badge><Badge tono="aviso">Por vencer</Badge><Badge tono="peligro">Vencida</Badge><Badge tono="pri">Solo reales</Badge></div>
          <div className="flex flex-wrap gap-2"><Chip>Chip</Chip><Chip activo>Activo</Chip><Chip contorno>Contorno</Chip><PersonaChip persona={PERSONAS[1]} onQuitar={() => {}} /></div>
          <div className="flex items-center gap-3"><Punto tono="exito" />Operativo<Punto tono="aviso" />En mantención<Punto tono="peligro" />No operativo</div>
        </Sec>
        <Sec t="Campos">
          <div className="grid grid-cols-2 gap-3">
            <Field etiqueta="Fecha" htmlFor="m-f" ayuda="dd-mm-aaaa"><FechaInput id="m-f" value={fecha} onChange={setFecha} /></Field>
            <Field etiqueta="Hora (24 h)" htmlFor="m-h"><HoraInput id="m-h" value={hora} onChange={setHora} /></Field>
            <Field etiqueta="Texto" htmlFor="m-t" error="Falta la dirección."><Input id="m-t" invalido placeholder="Dirección" /></Field>
            <Field etiqueta="Selector" htmlFor="m-s"><Select id="m-s"><option>B-2</option><option>HX-2</option><option>H-2</option></Select></Field>
          </div>
          <Field etiqueta="Observaciones" htmlFor="m-o" opcional><Textarea id="m-o" /></Field>
          <Buscador value={q} onChange={setQ} placeholder="Buscar por nombre o UID" />
        </Sec>
        <Sec t="Controles">
          <Segmented etiqueta="Ejemplo" valor={seg} onCambio={setSeg} opciones={[{ valor: 'a', texto: 'Diurna' }, { valor: 'b', texto: 'Nocturna' }]} />
          <div className="flex items-center gap-3"><Switch activo={sw} onCambio={setSw} etiqueta="De turno" />De turno<Marca activa /><Marca activa={false} /></div>
          <SelectorNumero etiqueta="Pieza" valor={pieza} opciones={['1', '2', '3']} onCambio={setPieza} />
          <PersonaPicker etiqueta="Mando de Compañía" valor={p} onCambio={setP} personas={PERSONAS} />
        </Sec>
        <Sec t="Avisos, toasts y diálogos">
          <Aviso tono="aviso" icono="candado" titulo="Cierra tu sesión si el equipo es compartido">Así nadie más registra a tu nombre.</Aviso>
          <Aviso tono="info" titulo="Estás editando una guardia existente" />
          <div className="flex flex-wrap gap-2"><Button tam="sm" variante="secundario" onClick={() => toast.ok('Guardia guardada.')}>Toast de éxito</Button><Button tam="sm" variante="secundario" onClick={() => toast.error('No se pudo guardar.')}>Toast de error</Button>
            <Button tam="sm" variante="secundario" onClick={async () => { if (await confirmar({ titulo: '¿Eliminar el parte?', texto: 'No se puede deshacer.', accion: 'Eliminar', destructivo: true })) toast.info('Confirmado.'); }}>Confirmación</Button>
            <Button tam="sm" variante="secundario" onClick={() => setHoja(true)}>Abrir hoja</Button></div>
          <Sheet abierto={hoja} onCerrar={() => setHoja(false)} titulo="Hoja de ejemplo" descripcion="En celular sube desde abajo; en escritorio es un modal." pie={<Button onClick={() => setHoja(false)}>Listo</Button>}><p>Contenido de la hoja.</p></Sheet>
        </Sec>
        <Sec t="Datos">
          <Kpis><KPI etiqueta="Partes" valor={252} detalle="4,9 por semana" /><KPI etiqueta="Duración" valor="1 h 49 min" /></Kpis>
          <Barra pct={64} /><Barra pct={30} color={colorMaquina('HX-2')} alto={10} />
          <Kv filas={[['UID', 'B2-PIT-003'], ['Ubicación', 'B-2 · G3 · Superior']]} />
          <div className="flex items-center gap-2"><Avatar nombre="Matías Schwerter Paredes" clave="225" tam="lg" /><Avatar nombre="Felipe Andrade Gallardo" clave="226" /><Avatar nombre="Ignacio Grob Muñoz" clave="231" tam="sm" /></div>
          <DataTable csv="ejemplo.csv" columnas={[{ k: 'acto', t: 'Acto' }, { k: 'n', t: 'Partes', num: true }]} filas={[{ acto: '10-2-1', n: 71 }, { acto: '10-4-1', n: 23 }, { acto: '10-9', n: 22 }]} orden="n" />
        </Sec>
        <Sec t="Estados"><ListaSkeleton filas={2} /><EmptyState tipo="busqueda" titulo="Sin resultados" texto="Nada coincide con la búsqueda." /><ErrorState error="Sin conexión con el servidor." onReintentar={() => {}} /></Sec>
        <Sec t="Ilustraciones y marca"><div className="flex flex-wrap items-end gap-4"><Escudo tam={72} /><CascoCheck className="w-[120px]" />{(['inventario', 'partes', 'guardias'] as const).map((t) => <IlustracionVacio key={t} tipo={t} className="w-[110px]" />)}</div></Sec>
      </div>
    </Pagina>
  );
}
