import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSesion } from '@/auth/sesion';
import { estadistica } from '@/lib/informe/catalogo';
import { bloqueDe, defVacia, filtrosDe, leerDefinicion, MAX_BLOQUES, nuevoId, periodoDe, tituloDe, type BloqueInforme, type DefInforme } from '@/lib/informe/definicion';
import { lista } from '@/lib/informe/piezas';
import { useEstadisticas } from '../contexto';

export interface PlantillaAbierta { id: number; nombre: string }
interface Estado { def: DefInforme; plantilla: PlantillaAbierta | null; /** Cómo estaba al abrirla o guardarla: sirve para saber si hay cambios. */ base: string }
export const nombreBloque = (b: BloqueInforme) => (b.tipo === 'texto' ? b.titulo.trim() || 'Texto' : tituloDe(b));

/** Informe que se está armando. Queda como borrador en este equipo, por persona, para retomarlo al volver. */
export function useInforme() {
  const { datos, f, hoy, op } = useEstadisticas();
  const { datos: sesion } = useSesion();
  const clave = 'pz-informe-borrador:' + (sesion?.sesion.usuario ?? '');
  const vacio = useCallback((): Estado => ({ def: defVacia(periodoDe(f, hoy), filtrosDe(f)), plantilla: null, base: '' }), [f, hoy]);
  const [inicial] = useState((): { e: Estado; avisos: string[] } => {
    try {
      const g = JSON.parse(localStorage.getItem(clave) ?? 'null') as Partial<Estado> | null, l = g && leerDefinicion(g.def, datos);
      // Un borrador sin contenido no vale la pena: se parte del período y los filtros que se están mirando.
      if (g && l && l.def.bloques.length) return { e: { def: l.def, plantilla: g.plantilla && typeof g.plantilla.id === 'number' ? g.plantilla : null, base: typeof g.base === 'string' ? g.base : '' }, avisos: l.avisos };
    } catch { /* borrador ilegible */ }
    return { e: vacio(), avisos: [] };
  });
  const [e, setE] = useState(inicial.e);
  const [avisos, setAvisos] = useState(inicial.avisos);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [quitado, setQuitado] = useState<{ b: BloqueInforme; pos: number } | null>(null);
  const [anuncio, setAnuncio] = useState('');
  /** Elemento recién agregado: la hoja lo lleva a la vista. */
  const [nuevo, setNuevo] = useState<string | null>(null);
  useEffect(() => { try { if (e.def.bloques.length) localStorage.setItem(clave, JSON.stringify(e)); else localStorage.removeItem(clave); } catch { /* sin almacenamiento */ } }, [e, clave]);

  const def = e.def, sucio = def.bloques.length > 0 && JSON.stringify(def) !== e.base;
  const cambiar = useCallback((c: Partial<DefInforme>) => setE((x) => ({ ...x, def: { ...x.def, ...c } })), []);
  const bloques = (l: BloqueInforme[]) => { setQuitado(null); cambiar({ bloques: l }); };
  const editar = useCallback((id: string, c: Partial<BloqueInforme>) => setE((x) => ({ ...x, def: { ...x.def, bloques: x.def.bloques.map((b) => (b.id === id ? ({ ...b, ...c } as BloqueInforme) : b)) } })), []);
  const lleno = def.bloques.length >= MAX_BLOQUES;

  const poner = (b: BloqueInforme, pos = def.bloques.length) => { bloques([...def.bloques.slice(0, pos), b, ...def.bloques.slice(pos)]); setAnuncio(`Agregado: ${nombreBloque(b)}. ${def.bloques.length + 1} en el informe.`); };
  /** Agrega una o varias estadísticas seguidas en la posición dada (al final si no se indica). */
  const agregar = (datosNuevos: string[], pos = def.bloques.length) => {
    const l = def.bloques.slice(), nuevos: BloqueInforme[] = []; let falta: string | null = null;
    // Se propone a las mismas personas del informe o, si no hay, la última que se consultó.
    const previas = [...l].reverse().flatMap((b) => (b.tipo === 'dato' ? [lista(b.op.personas)] : [])).find((x) => x.length) ?? (op.persona && datos.P[op.persona] ? [op.persona] : []);
    datosNuevos.slice(0, MAX_BLOQUES - l.length).forEach((dato) => {
      const s = estadistica(dato); if (!s) return;
      const id = nuevoId([...l, ...nuevos]), pide = s.opciones.some((o) => o.tipo === 'personas');
      nuevos.push(bloqueDe(s, id, pide ? { personas: previas } : {})); if (pide && !previas.length) falta ??= id;
    });
    if (!nuevos.length) return;
    l.splice(pos, 0, ...nuevos); bloques(l); setNuevo(nuevos[0].id); setAbierto(falta);
    setAnuncio(`Agregado: ${nuevos.map(nombreBloque).join(', ')}. ${l.length} en el informe.`);
  };
  const agregarTexto = (pos?: number) => { if (lleno) return; const id = nuevoId(def.bloques); poner({ id, tipo: 'texto', titulo: '', texto: '' }, pos); setAbierto(id); setNuevo(id); };
  const mover = (id: string, a: number) => {
    const i = def.bloques.findIndex((b) => b.id === id), p = Math.max(0, Math.min(def.bloques.length - 1, a)); if (i < 0 || i === p) return;
    const l = def.bloques.slice(), [b] = l.splice(i, 1); l.splice(p, 0, b); bloques(l); setAnuncio(`${nombreBloque(b)}: posición ${p + 1} de ${l.length}.`);
  };
  const duplicar = (id: string) => { const i = def.bloques.findIndex((b) => b.id === id); if (i < 0 || lleno) return; const n = nuevoId(def.bloques); poner({ ...structuredClone(def.bloques[i]), id: n }, i + 1); setAbierto(n); setNuevo(n); };
  const quitar = (id: string) => { const pos = def.bloques.findIndex((b) => b.id === id); if (pos < 0) return; const b = def.bloques[pos]; bloques(def.bloques.filter((x) => x.id !== id)); setQuitado({ b, pos }); setAnuncio(`Quitado: ${nombreBloque(b)}.`); if (abierto === id) setAbierto(null); };
  const deshacer = () => { if (quitado) poner({ ...quitado.b, id: nuevoId(def.bloques) }, quitado.pos); };
  const abrir = (d: DefInforme, plantilla: PlantillaAbierta | null, av: string[] = []) => { setE({ def: d, plantilla, base: JSON.stringify(d) }); setAvisos(av); setAbierto(null); setQuitado(null); };
  const descartar = () => { setE(vacio()); setAvisos([]); setAbierto(null); setQuitado(null); };
  const guardada = (p: PlantillaAbierta | null) => setE((x) => ({ ...x, plantilla: p, base: p ? JSON.stringify(x.def) : '' }));
  const usadas = useMemo(() => { const m = new Map<string, number>(); def.bloques.forEach((b) => { if (b.tipo === 'dato') m.set(b.dato, (m.get(b.dato) ?? 0) + 1); }); return m; }, [def.bloques]);

  return { def, plantilla: e.plantilla, sucio, avisos, setAvisos, abierto, setAbierto, nuevo, setNuevo, quitado, anuncio, lleno, usadas, cambiar, editar, agregar, agregarTexto, mover, duplicar, quitar, deshacer, abrir, descartar, guardada };
}
export type InformeEnCurso = ReturnType<typeof useInforme>;
