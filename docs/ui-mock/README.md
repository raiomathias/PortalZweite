# Backend simulado (mock) para capturas y desarrollo de UI

Simula **todas** las RPC de Supabase con datos inventados (40 personas, 252 partes, 239 guardias, 142 ítems de inventario).
Nunca contacta el Supabase real: Playwright intercepta `*.supabase.co`, el websocket de Realtime y Apps Script.

- `data.js` — datos de ejemplo. Reloj fijo: 27-11-2026 15:42 (Chile).
- `rpc.js` — `handle(nombreRpc, args)` devuelve la respuesta con la forma exacta que espera la app actual. **Sirve como especificación de las respuestas de cada RPC.**
- `capture.js` — abre la app y saca capturas de cada pantalla (móvil iPhone 13 y escritorio 1366×900).

Uso (desde la raíz del repo):
```bash
python3 -m http.server 8765 &
node docs/ui-mock/capture.js ambos        # o: movil | escritorio, y opcional un regex sobre el nombre de la captura, ej. `menu`
```
Las capturas quedan en `docs/ui-mock/cap/` (no versionar; cambiar con `CAP_DIR`). Login: usuario `225`, cualquier contraseña excepto `mala` (que simula el error de login).
Si existe `docs/ui-mock/vendor/` con las librerías se usan locales; si no, se descargan del CDN.
