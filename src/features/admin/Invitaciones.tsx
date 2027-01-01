import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, QrCode, Send } from 'lucide-react';
import * as api from '@/api';
import type { EstadoInvitacion, InvitacionNueva, Usuario } from '@/api/types';
import { Aviso, Avatar, Badge, Buscador, Button, Chip, Marca, Segmented, Sheet, TRAZO, useToast } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { plural } from '@/lib/formato';
import { enlaceInvitacion, mensajeInvitacion, pdfInvitaciones, qrDataUrl } from '@/lib/invitaciones';
import { coincide, plano } from '@/lib/buscar';

const nombreDe = (p: Usuario) => p.nombre_persona || p.nombre || p.usuario;
const ESTADO: Record<EstadoInvitacion['estado'], { texto: string; tono: 'exito' | 'aviso' | 'neutro' }> = {
  usada: { texto: 'Cuenta activada', tono: 'exito' }, pendiente: { texto: 'Invitación pendiente', tono: 'aviso' }, vencida: { texto: 'Invitación vencida', tono: 'neutro' },
};
export function BadgeInvitacion({ e, sinGuion }: { e?: EstadoInvitacion; sinGuion?: boolean }) {
  if (!e) return sinGuion ? null : <span className="text-tinta3">—</span>;
  const x = ESTADO[e.estado];
  return <Badge tono={x.tono} title={e.estado === 'usada' && e.usado_en ? 'Activada el ' + fFecha(e.usado_en) : 'Vence el ' + fFecha(e.expira_en)}>{x.texto}</Badge>;
}

async function copiar(t: string) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }
function descargar(blob: Blob, nombre: string) { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }

/** Generar invitaciones personales y compartirlas (WhatsApp u otra app, copiar, QR o PDF para imprimir). */
export function Invitaciones({ abierto, onCerrar, personas, estados, listas }: { abierto: boolean; onCerrar: () => void; personas: Usuario[]; estados: Record<string, EstadoInvitacion>; /** Invitaciones ya creadas: se abre directo en los enlaces para enviar. */ listas?: InvitacionNueva[] | null }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState<'sin' | 'todos'>('sin');
  const [texto, setTexto] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [dias, setDias] = useState<'3' | '7' | '30'>('7');
  const [hechas, setHechas] = useState<InvitacionNueva[] | null>(null);
  const [qr, setQr] = useState<Record<string, string>>({});
  useEffect(() => { if (abierto) { setSel(new Set()); setHechas(listas ?? null); setQr({}); setTexto(''); setFiltro('sin'); } }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(() => {
    const t = plano(texto);
    return personas.filter((p) => (filtro === 'todos' || estados[p.usuario]?.estado !== 'usada') && coincide(t, nombreDe(p) + ' ' + p.usuario))
      .sort((a, b) => nombreDe(a).localeCompare(nombreDe(b), 'es'));
  }, [personas, estados, filtro, texto]);
  const todosVisibles = lista.length > 0 && lista.every((p) => sel.has(p.usuario));
  const alternar = (u: string) => setSel((s) => { const n = new Set(s); if (n.has(u)) n.delete(u); else n.add(u); return n; });

  const crear = useMutation({
    mutationFn: () => api.pdAdminCrearInvitaciones(Array.from(sel), Number(dias)),
    onSuccess: (r) => { setHechas(r); void qc.invalidateQueries({ queryKey: ['admin', 'invitaciones'] }); toast.ok(plural(r.length, 'invitación generada', 'invitaciones generadas') + '.'); },
    onError: (e: Error) => toast.error(e.message),
  });
  const compartir = async (inv: InvitacionNueva) => {
    const msg = mensajeInvitacion(inv);
    if (navigator.share) { try { await navigator.share({ title: 'Invitación Portal Zweite', text: msg }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    if (await copiar(msg)) toast.ok('Mensaje copiado. Pégalo en WhatsApp para ' + inv.nombre.split(' ')[0] + '.'); else toast.error('No se pudo copiar. Usa «Ver QR».');
  };
  const verQr = async (inv: InvitacionNueva) => { if (!qr[inv.usuario]) { const d = await qrDataUrl(enlaceInvitacion(inv.codigo)); setQr((q) => ({ ...q, [inv.usuario]: d })); } else setQr((q) => { const n = { ...q }; delete n[inv.usuario]; return n; }); };

  return (
    <Sheet abierto={abierto} onCerrar={onCerrar} ancho="lg" titulo={hechas?.length === 1 ? `Invitación de ${hechas[0].nombre}` : 'Invitaciones personales'}
      descripcion={hechas ? 'Envía a cada persona su invitación. Cada una crea su propia contraseña.' : 'Cada persona recibe un enlace o QR de un solo uso para crear su propia contraseña. Tú no la conocerás.'}
      pie={hechas
        ? <><Button variante="secundario" icono={<Download size={18} strokeWidth={TRAZO} />} onClick={async () => descargar(await pdfInvitaciones(hechas), 'Invitaciones_Portal_Zweite.pdf')}>PDF para imprimir</Button><Button onClick={onCerrar}>Listo</Button></>
        : <><Button variante="secundario" onClick={onCerrar}>Cancelar</Button><Button onClick={() => crear.mutate()} cargando={crear.isPending} disabled={!sel.size}>{sel.size ? 'Generar ' + plural(sel.size, 'invitación', 'invitaciones') : 'Elige personas'}</Button></>}>
      {hechas ? (
        <>
          <Aviso tono="aviso" titulo="Los enlaces solo se ven ahora">Por seguridad no se guardan. Si cierras esta ventana sin enviarlos, genera invitaciones nuevas (las anteriores quedan anuladas).</Aviso>
          <div className="overflow-hidden rounded-[14px] border border-linea">
            {hechas.map((inv) => (
              <div key={inv.usuario} className="flex flex-col gap-2 border-b border-linea px-3 py-2.5 last:border-b-0">
                <div className="flex items-center gap-2.5">
                  <Avatar nombre={inv.nombre} clave={inv.usuario} tam="sm" />
                  <div className="min-w-0 flex-1"><b className="block truncate">{inv.nombre}</b><span className="text-[12px] text-tinta2">Clave {inv.usuario} · vence el {fFecha(inv.expira_en)}</span></div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button tam="sm" icono={<Send size={15} strokeWidth={TRAZO} />} onClick={() => compartir(inv)}>Enviar</Button>
                  <Button tam="sm" variante="secundario" icono={<Copy size={15} strokeWidth={TRAZO} />} onClick={async () => { if (await copiar(enlaceInvitacion(inv.codigo))) toast.ok('Enlace copiado.'); }}>Copiar enlace</Button>
                  <Button tam="sm" variante="secundario" icono={<QrCode size={15} strokeWidth={TRAZO} />} aria-expanded={!!qr[inv.usuario]} onClick={() => verQr(inv)}>{qr[inv.usuario] ? 'Ocultar QR' : 'Ver QR'}</Button>
                </div>
                {qr[inv.usuario] && <img src={qr[inv.usuario]} alt={`Código QR de la invitación de ${inv.nombre}`} className="size-56 self-center rounded-lg border border-linea bg-white p-1" />}
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Chip activo={filtro === 'sin'} contorno={filtro !== 'sin'} onClick={() => setFiltro('sin')}>Sin cuenta activada</Chip>
            <Chip activo={filtro === 'todos'} contorno={filtro !== 'todos'} onClick={() => setFiltro('todos')}>Todos</Chip>
          </div>
          <Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre o clave" etiqueta="Buscar personas" />
          <div className="flex items-center gap-2">
            <span className="flex-1 text-[13px] text-tinta2">{plural(sel.size, 'persona elegida', 'personas elegidas')}</span>
            <Button variante="fantasma" tam="sm" disabled={!lista.length} onClick={() => setSel((s) => { const n = new Set(s); lista.forEach((p) => (todosVisibles ? n.delete(p.usuario) : n.add(p.usuario))); return n; })}>{todosVisibles ? 'Quitar los visibles' : 'Elegir los visibles'}</Button>
          </div>
          <div className="max-h-[42vh] overflow-y-auto rounded-[14px] border border-linea lg:max-h-[360px]">
            {lista.map((p) => (
              <button key={p.usuario} type="button" role="checkbox" aria-checked={sel.has(p.usuario)} onClick={() => alternar(p.usuario)} className="flex w-full items-center gap-2.5 border-b border-linea px-3 py-2.5 text-left last:border-b-0 hover:bg-surf2">
                <Avatar nombre={nombreDe(p)} clave={p.usuario} foto={p.foto_url} tam="sm" />
                <span className="min-w-0 flex-1"><span className="block truncate">{nombreDe(p)}</span><span className="text-[12px] text-tinta2">Clave {p.usuario}</span></span>
                <BadgeInvitacion e={estados[p.usuario]} sinGuion />
                <Marca activa={sel.has(p.usuario)} />
              </button>
            ))}
            {!lista.length && <p className="px-3 py-4 text-center text-tinta2">{filtro === 'sin' && !texto ? 'Todas las personas ya activaron su cuenta.' : 'Nadie coincide con la búsqueda.'}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-tinta2">Vigencia</span>
            <Segmented etiqueta="Vigencia de la invitación" valor={dias} onCambio={setDias} opciones={[{ valor: '3', texto: '3 días' }, { valor: '7', texto: '7 días' }, { valor: '30', texto: '30 días' }]} />
          </div>
          <p className="text-[12px] text-tinta3">Si una persona ya tenía una invitación sin usar, se anula y queda solo la nueva. Al activar, se cierran las sesiones abiertas de esa cuenta en otros equipos.</p>
        </>
      )}
    </Sheet>
  );
}
