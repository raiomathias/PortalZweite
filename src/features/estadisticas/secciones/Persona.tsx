import { useMemo } from 'react';
import { Field, Select } from '@/components/ui';
import { opcionesPersona, sPersona } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { useEstadisticas } from '../contexto';

/** Ficha por persona: sus partes y guardias dentro de los filtros activos. */
export default function Persona() {
  const { F, ctx, datos, op, setOp } = useEstadisticas();
  const personas = useMemo(() => opcionesPersona(datos), [datos]);
  const bloques = useMemo(() => sPersona(F, ctx, op.persona), [F, ctx, op.persona]);
  return (
    <Seccion>
      <Field etiqueta="Persona" htmlFor="es-persona" className="no-imprimir max-w-[420px]">
        <Select id="es-persona" value={op.persona} onChange={(e) => setOp({ persona: e.target.value })}>
          <option value="">— Elige una persona —</option>
          {personas.map(([c, t]) => <option key={c} value={c}>{t}</option>)}
        </Select>
      </Field>
      <Bloques bloques={bloques} />
    </Seccion>
  );
}
