import { createClient } from '@supabase/supabase-js';
import { carpeta } from '@/lib/base';

const env = import.meta.env;
export const ES_MOCK = env.VITE_MOCK === '1';
const url = ES_MOCK ? new URL(carpeta().replace(/\/$/, '') + env.VITE_SUPABASE_URL, location.origin).toString() : env.VITE_SUPABASE_URL;

export const supabase = createClient(url, env.VITE_SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
export const BUCKET_FOTOS = env.VITE_BUCKET_FOTOS || 'fotos-materiales';

const CLAVE_TOKEN = 'token';
/** El token vive en sessionStorage, como hoy: al cerrar el navegador se cierra la sesión. */
export const tokenGuardado = () => sessionStorage.getItem(CLAVE_TOKEN);
export const guardarToken = (t: string | null) => (t ? sessionStorage.setItem(CLAVE_TOKEN, t) : sessionStorage.removeItem(CLAVE_TOKEN));

export class ErrorApi extends Error {
  code?: string;
  constructor(message: string, code?: string) { super(message); this.name = 'ErrorApi'; this.code = code; }
}
const MSG_RED = 'No hay conexión con el servidor. Revisa tu señal e intenta de nuevo.';

/** Llama una RPC agregando `p_token` (salvo `login`). Lanza ErrorApi con el mensaje del servidor. */
export async function rpc<T>(nombre: string, args: Record<string, unknown> = {}, conToken = true): Promise<T> {
  const params = conToken ? { p_token: tokenGuardado(), ...args } : args;
  let res;
  try { res = await supabase.rpc(nombre, params); } catch { throw new ErrorApi(MSG_RED, 'RED'); }
  if (res.error) {
    const m = res.error.message || '';
    if (/failed to fetch|networkerror|load failed/i.test(m)) throw new ErrorApi(MSG_RED, 'RED');
    throw new ErrorApi(m || 'Ocurrió un error inesperado.', res.error.code);
  }
  return res.data as T;
}
