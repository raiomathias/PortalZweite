/** Carpeta donde está publicado el portal («/» en el dominio propio, «/PortalZweite/» en GitHub Pages). Se deduce de la página abierta. */
export const carpeta = () => new URL(import.meta.env.BASE_URL, location.href).pathname.replace(/[^/]*$/, '');
