# Portal Zweite

Portal de la 2ª Compañía de Bomberos «Germania» de Puerto Montt: partes de emergencia, guardias, material mayor (carros y su estado), conductores habilitados por carro, inventario de material menor, perfil con ranking, panel de administración con cargos y permisos configurables, estadísticas y exportación a Excel.

Interfaz en React + TypeScript + Tailwind sobre las mismas funciones (RPC) de Supabase de siempre. El backend no cambió.

## Uso

```bash
npm install
npm run dev:mock     # con datos de ejemplo (docs/ui-mock), sin tocar la base real. Usuario 225, cualquier contraseña
npm run dev          # contra Supabase (valores de .env)
npm test             # pruebas de lógica (Vitest): estadísticas y PDF iguales a la versión anterior
npm run e2e          # pruebas de punta a punta (Playwright) contra los datos de ejemplo
npm run build        # compila a dist/
```

`#/_ui` muestra todos los componentes del sistema de diseño en claro y oscuro.

## Estructura

| Carpeta | Contenido |
|---|---|
| `src/api/` | Una función tipada por RPC, Storage, Realtime y Apps Script |
| `src/auth/` | Sesión (token en `sessionStorage`), permisos y menús del panel admin |
| `src/components/ui/` | Sistema de diseño |
| `src/features/` | Emergencia, guardia, perfil, inventario, admin, estadísticas |
| `src/lib/` | Fechas (America/Santiago), formatos es-CL, cálculos de estadísticas, PDF |
| `legacy/` | La app anterior, intacta. Se publica en `/legacy/` para poder volver atrás |
| `sql/` | Respaldos de las funciones SQL. Los archivos `2026-12_*.sql` son migraciones ya aplicadas en Supabase (seguridad, material mayor, conductores y cargos) |
| `docs/` | Plan de rediseño, capturas, prototipo y backend simulado |

## Publicación

`.github/workflows/deploy.yml` compila y publica `dist/` en GitHub Pages al subir cambios a `main`. Requiere, una sola vez, elegir **GitHub Actions** en *Settings → Pages → Source*.

La configuración va en variables `VITE_*` (ver `.env.example`). La versión que se muestra en el menú del avatar sale de `package.json`.
