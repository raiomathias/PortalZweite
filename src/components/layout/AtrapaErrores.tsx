import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { esErrorDeCarga, recargarUnaVez } from '@/lib/recarga';

interface Props { children: ReactNode; /** Al cambiar (p. ej. la ruta), se vuelve a intentar mostrar el contenido. */ clave?: string; pantallaCompleta?: boolean }
interface Estado { error: Error | null; clave?: string }

/** Si algo falla al dibujar una pantalla, muestra un aviso con «Recargar» en vez de dejar la página en blanco. */
export class AtrapaErrores extends Component<Props, Estado> {
  state: Estado = { error: null, clave: this.props.clave };
  static getDerivedStateFromError(error: Error): Partial<Estado> { return { error }; }
  static getDerivedStateFromProps(p: Props, s: Estado): Partial<Estado> | null { return p.clave !== s.clave ? { clave: p.clave, error: null } : null; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Error en pantalla', error, info.componentStack);
    if (esErrorDeCarga(error)) recargarUnaVez();
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const version = esErrorDeCarga(error);
    return (
      <div role="alert" className={this.props.pantallaCompleta ? 'grid min-h-full place-items-center bg-fondo p-6' : 'grid place-items-center px-4 py-16'}>
        <div className="flex max-w-[420px] flex-col items-center gap-3 rounded-2xl border border-linea bg-surf p-6 text-center text-tinta">
          <h2 className="titulo text-[20px]">{version ? 'Hay una versión nueva del portal' : 'Algo falló al abrir esta pantalla'}</h2>
          <p className="text-[14px] text-tinta2">{version ? 'Recarga para usar la versión más reciente.' : 'Recarga la página. Si vuelve a pasar, avísale al administrador.'}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => window.location.reload()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-boton px-4 font-semibold text-white hover:bg-boton-hover"><RefreshCw size={17} aria-hidden />Recargar</button>
            <button type="button" onClick={() => { window.location.hash = '#/'; this.setState({ error: null }); }} className="inline-flex h-11 items-center rounded-xl border border-linea px-4 font-semibold text-pri">Ir al inicio</button>
          </div>
        </div>
      </div>
    );
  }
}
