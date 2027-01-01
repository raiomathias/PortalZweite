import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Eye, EyeOff, IdCard, MailPlus, Pencil, Trash2, UserCheck, UserX } from 'lucide-react';
import type { EstadoInvitacion, Usuario } from '@/api/types';
import { Aviso, Avatar, Badge, Button, Sheet, TRAZO } from '@/components/ui';
import type { Accesos, CargoVigente } from '@/lib/accesos';
import { fFecha } from '@/lib/fechas';
import { CATEGORIAS, cn, type Categoria } from '@/lib/formato';
import { BadgeInvitacion } from './Invitaciones';

const I = { size: 18, strokeWidth: TRAZO };
export const nombreDe = (p: Usuario) => p.nombre_persona || p.nombre || p.usuario;
export const categoriaDe = (p: Usuario) => CATEGORIAS[(p.categoria || 'activos') as Categoria] ?? String(p.categoria);

export function Marcas({ p }: { p: Usuario }) {
  return <>{p.es_encargado && <Badge>Jefe de guardia o mando</Badge>}{p.conductor_rentado ? <Badge tono="pri">Conductor rentado</Badge> : p.es_conductor && <Badge>Conductor</Badge>}{p.baja_en ? <Badge tono="peligro">De baja</Badge> : p.lista === false && <Badge tono="aviso">Fuera de las listas</Badge>}</>;
}

export interface AccionesPersona { editar: () => void; invitar: () => void; baja: (dar: boolean) => void; eliminar: () => void }
/** Una persona: quién es, qué puede hacer hoy y por qué, y lo que se puede hacer con su cuenta. */
export function PanelPersona({ persona, accesos, cargo, invitacion, ocupado, esYo, acciones, onCerrar }: {
  persona: Usuario | null; /** undefined mientras cargan. */ accesos?: Accesos; cargo?: CargoVigente | null; invitacion?: EstadoInvitacion; ocupado: boolean; esYo: boolean; acciones: AccionesPersona; onCerrar: () => void;
}) {
  const nav = useNavigate();
  const [clave, setClave] = useState(false);
  const [mas, setMas] = useState(false);
  useEffect(() => { setClave(false); setMas(false); }, [persona?.usuario]);
  const p = persona;
  return (
    <Sheet abierto={!!p} onCerrar={() => { if (!ocupado) onCerrar(); }} titulo={p ? nombreDe(p) : ''} descripcion={p ? `Clave ${p.usuario} · ${categoriaDe(p)}` : undefined}
      pie={p && (p.baja_en
        ? <Button icono={<UserCheck {...I} />} cargando={ocupado} onClick={() => acciones.baja(false)}>Reactivar</Button>
        : <><Button variante="secundario" icono={<MailPlus {...I} />} disabled={ocupado} onClick={acciones.invitar}>Invitar</Button><Button icono={<Pencil {...I} />} disabled={ocupado} onClick={acciones.editar}>Editar</Button></>)}>
      {p && (
        <>
          <div className="flex items-center gap-3">
            <Avatar nombre={nombreDe(p)} clave={p.usuario} foto={p.foto_url} tam="lg" />
            <div className="flex min-w-0 flex-1 flex-wrap gap-1"><Badge tono="neutro">{p.permisos}</Badge>{cargo && <Badge tono="pri">{cargo.nombre}</Badge>}<Marcas p={p} /><BadgeInvitacion e={invitacion} sinGuion /></div>
          </div>
          {p.baja_en && <Aviso tono="aviso" titulo={`De baja desde el ${fFecha(p.baja_en)}`}>No puede ingresar ni aparece en las listas. Su historial se conserva.</Aviso>}
          {!p.baja_en && (
            <section aria-label="Qué puede hacer hoy" className="flex flex-col gap-1.5">
              <h3 className="eyebrow">Qué puede hacer hoy</h3>
              <dl className="overflow-hidden rounded-[14px] border border-linea">
                <Linea que="Registrar guardias y emergencias" porque="Todas las personas con cuenta" />
                {accesos ? <>
                  <Linea que={`Inventario: ${accesos.inventario[0].toLowerCase()}${accesos.inventario.slice(1)}`} porque={cargo?.da === 'Oficial' && !accesos.admin ? `Cargo ${cargo.nombre} (${cargo.clave})` : `Tipo de usuario ${p.permisos}`} />
                  {accesos.admin ? <Linea que="Panel admin: todo" porque={p.permisos} />
                    : accesos.panel.map((a) => <Linea key={a.p} que={a.titulo} porque={a.porque.join(' y ')} />)}
                </> : <p className="px-3.5 py-2.5 text-[13px] text-tinta2" role="status">Cargando sus accesos…</p>}
              </dl>
              {accesos && !accesos.admin && !accesos.panel.length && <p className="text-[12.5px] text-tinta2">No tiene acceso al Panel admin.</p>}
            </section>
          )}
          {/* El servidor la envía solo al usuario 214 (`sql/contrasenas_solo_214.sql`). */}
          {p.contrasena != null && (
            <div className="flex min-h-11 items-center gap-2 rounded-[14px] border border-linea py-1 pr-1.5 pl-3.5 text-[13.5px]">
              <span className="text-tinta2">Contraseña</span><span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{clave ? p.contrasena : '••••••••'}</span>
              <Button variante="fantasma" tam="sm" className="h-11 lg:h-9" aria-pressed={clave} aria-label={`${clave ? 'Ocultar' : 'Ver'} la contraseña de ${nombreDe(p)}`} icono={clave ? <EyeOff {...I} /> : <Eye {...I} />} onClick={() => setClave((v) => !v)}>{clave ? 'Ocultar' : 'Ver'}</Button>
            </div>
          )}
          <Button variante="secundario" className="shrink-0" icono={<IdCard {...I} />} onClick={() => nav(`/admin/personal/${encodeURIComponent(p.usuario)}`)}>Ver su actividad</Button>
          {!esYo && (
            <div className="flex flex-col gap-2">
              <button type="button" aria-expanded={mas} onClick={() => setMas((v) => !v)} className="flex min-h-11 items-center gap-1.5 self-start text-[13.5px] font-semibold text-tinta2"><ChevronDown size={16} strokeWidth={TRAZO} className={cn('transition-transform duration-150', mas && 'rotate-180')} />Retirar a esta persona</button>
              {mas && (
                <div className="flex flex-col gap-3 rounded-[14px] border border-linea p-3.5">
                  {/* Sin `sql/dar_de_baja.sql` el servidor no envía `baja_en` y solo queda eliminar. */}
                  {!p.baja_en && 'baja_en' in p && <div className="flex flex-col gap-1.5"><p className="text-[13px] text-tinta2">Deja de ingresar y sale de las listas. Conserva su historial y se puede reactivar.</p><Button variante="secundario" icono={<UserX {...I} />} disabled={ocupado} onClick={() => acciones.baja(true)}>Dar de baja</Button></div>}
                  <div className="flex flex-col gap-1.5"><p className="text-[13px] text-tinta2">Solo para cuentas creadas por error: borra también sus cargos y preselecciones.</p><Button variante="fantasma" className="text-peligro! hover:bg-peligro-soft" icono={<Trash2 {...I} />} disabled={ocupado} onClick={acciones.eliminar}>Eliminar definitivamente</Button></div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
function Linea({ que, porque }: { que: string; porque: string }) {
  return <div className="border-b border-linea px-3.5 py-2.5 last:border-b-0"><dt className="text-[13.5px] font-medium">{que}</dt><dd className="text-[12.5px] text-tinta2">{porque}</dd></div>;
}
