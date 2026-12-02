/** Invitaciones personales: enlace, mensaje para compartir, QR, hoja imprimible y reglas de contraseña. */
import type { InvitacionNueva } from '@/api/types';
import { fFecha } from './fechas';

/** Enlace que abre la pantalla de activación con el código. */
export function enlaceInvitacion(codigo: string): string {
  const base = location.origin + import.meta.env.BASE_URL.replace(/\/?$/, '/');
  return `${base}#/activar/${encodeURIComponent(codigo)}`;
}
const primerNombre = (n: string) => n.trim().split(/\s+/)[0] || n;
export function mensajeInvitacion(inv: InvitacionNueva): string {
  return `Hola ${primerNombre(inv.nombre)}: esta es tu invitación personal al Portal Zweite (2ª Compañía). Ábrela y crea tu propia contraseña. ` +
    `Vence el ${fFecha(inv.expira_en)} y sirve una sola vez. No la compartas: es solo para ti.\n${enlaceInvitacion(inv.codigo)}`;
}

/** QR como imagen PNG (data URL). */
export async function qrDataUrl(texto: string, tam = 480): Promise<string> {
  const QR = await import('qrcode');
  return QR.toDataURL(texto, { width: tam, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0B2A52', light: '#FFFFFF' } });
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Las mismas reglas que valida el servidor (`pd_activar_cuenta`), para avisar antes de enviar. */
export function reglasContrasena(clave: string, nombre: string, usuario: string): Array<{ ok: boolean; texto: string }> {
  const letras = normalizar(clave).replace(/[^a-z0-9]/g, '');
  const partes = normalizar(nombre).split(/[^a-z]+/).filter((p) => p.length >= 3);
  const nombreApellido = partes.length >= 2 && letras.includes(partes[0]) && partes.slice(1).some((a) => letras.includes(a));
  const generica = /^(0123456789|12345678|123456789|87654321|11111111|00000000|password|contrasena|bomberos|germania|segunda|zweite|portalzweite)/.test(letras);
  return [
    { ok: clave.length >= 8, texto: 'Al menos 8 caracteres' },
    { ok: !!clave && !nombreApellido, texto: 'Sin tu nombre y apellido' },
    { ok: !!clave && letras !== normalizar(usuario).replace(/[^a-z0-9]/g, '') && !generica, texto: 'Que no sea tu clave ni una palabra fácil (germania, bomberos, 12345678…)' },
  ];
}

/** Hoja tamaño carta con tarjetas recortables (2 × 4): QR, nombre, clave, vencimiento e instrucciones. */
export async function pdfInvitaciones(invs: InvitacionNueva[]): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = 612, H = 792, M = 30, cols = 2, filas = 4, cw = (W - 2 * M) / cols, ch = (H - 2 * M) / filas;
  for (let k = 0; k < invs.length; k++) {
    const i = k % (cols * filas);
    if (k > 0 && i === 0) doc.addPage();
    const inv = invs[k], x = M + (i % cols) * cw, y = M + Math.floor(i / cols) * ch;
    doc.setLineDashPattern([3, 3], 0); doc.setDrawColor(170); doc.setLineWidth(0.5); doc.rect(x, y, cw, ch); doc.setLineDashPattern([], 0);
    const q = await qrDataUrl(enlaceInvitacion(inv.codigo), 300), lado = ch - 44;
    doc.addImage(q, 'PNG', x + 10, y + 22, lado, lado);
    const tx = x + lado + 22, tw = cw - lado - 32;
    doc.setTextColor(11, 42, 82); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text('PORTAL ZWEITE · 2ª COMPAÑÍA', x + 10, y + 15);
    doc.setTextColor(20); doc.setFontSize(12);
    const nl: string[] = doc.splitTextToSize(inv.nombre, tw); doc.text(nl.slice(0, 2), tx, y + 34);
    let yy = y + 34 + nl.slice(0, 2).length * 14 + 2;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text('Clave ' + inv.usuario, tx, yy); yy += 18;
    doc.setFontSize(8.5);
    const ins: string[] = doc.splitTextToSize('Escanea el código con la cámara del celular y crea tu propia contraseña. Sirve una sola vez. No la compartas.', tw);
    doc.text(ins, tx, yy); yy += ins.length * 10.5 + 6;
    doc.setFont('helvetica', 'bold'); doc.text('Vence el ' + fFecha(inv.expira_en), tx, yy); yy += 14;
    doc.setFont('courier', 'normal'); doc.setFontSize(8); doc.setTextColor(90); doc.text('Código: ' + inv.codigo, tx, Math.min(yy, y + ch - 10));
    doc.setTextColor(0);
  }
  return doc.output('blob');
}
