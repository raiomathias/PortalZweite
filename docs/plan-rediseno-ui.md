# Plan de rediseño UI · Portal Zweite

> **Para:** Fable (agente que ejecuta).
> **Autor del encargo:** Matías, administrador del portal de la 2ª Compañía de Bomberos «Germania» de Puerto Montt.
> **Objetivo:** reescribir la interfaz completa en **React + TypeScript + Tailwind**, con identidad visual propia **azul**, pensada primero para celular, con animaciones e ilustraciones. Debe mantener el **100 % de las funciones** y **las mismas RPC de Supabase**.

---

## 0. Regla número uno: primero un prototipo para aprobar

**No toques el código de la app hasta que Matías apruebe el prototipo.**

1. Construye un **Artifact de claude.ai** (página interactiva) con el rediseño de estas pantallas, en vista de celular y de escritorio:
   - Login
   - Inicio/menú y navegación
   - Registrar emergencia (los pasos del asistente)
   - Pantalla de parte registrado
   - Registrar guardia
   - Mi perfil con ranking
   - Inventario: mapa del carro, lista, ficha de ítem y niveles de carga
   - Panel admin: lista de partes y editor de parte
   - Estadísticas: resumen y asistencia por llamado
   - Estados vacío, cargando y error
2. Usa los datos de ejemplo de `docs/ui-mock/data.js`, no datos reales.
3. Muestra el modo claro y el oscuro (con un interruptor) y las animaciones funcionando.
4. Entrega el link y **espera la aprobación**. Las opciones marcadas **[Opcional · confirmar]** en este plan se deciden en esa revisión.
5. Recién con el prototipo aprobado ejecuta las fases 1 a 6.

---

## 1. Material de referencia en el repo

| Ruta | Qué es |
|---|---|
| `docs/ui-capturas/actual/` | 42 capturas de la UI actual: `movil-*` (iPhone 13, reducidas al 50 %) y `escritorio-*` (1366 px). Los archivos `-vista` muestran solo la primera pantalla. |
| `docs/ui-capturas/marca/escudo-2da-compania.png` | Escudo oficial (PNG con transparencia, 823×1024). |
| `docs/ui-capturas/marca/sitio-oficial-referencia.png` | Captura de segundapuertomontt.cl como referencia de marca. |
| `docs/ui-mock/` | **Backend simulado**: `rpc.js` responde todas las RPC con la forma exacta que usa la app actual. Úsalo como **especificación de datos**, para el prototipo y para las pruebas e2e. Lee su README. |
| `*.sql` en la raíz | Respaldos de las funciones SQL. Documentan permisos y formas de respuesta. |

---

## 2. Diagnóstico de la UI actual

### 2.1 Identidad y coherencia
- **Tres nombres distintos:** la pestaña del navegador dice «Material Menor - Bomberos», el login dice «Material Menor / Control de inventario» y el menú dice «🔥 Portal Zweite». El nombre oficial pasa a ser **Portal Zweite**.
- **Emojis como íconos** en todos lados (🚒📋📦👤🛠️📷🔋☁️🎛️). Se ven distintos en cada sistema operativo y dan aspecto de prototipo.
- **Azul cielo deslavado** (`#5aa9e6`) con texto blanco: contraste de unos 2,6:1, **no cumple WCAG AA**. El encabezado se ve apagado.
- **Restos de un tema anterior en burdeos:**
  - el anillo de foco usa `rgba(124,45,61,.15)` (`estilos.css`, en `input:focus`);
  - `.gp-yo` tiene sombra burdeos;
  - el texto del modo oscuro es rosado (`#f2e9e7`);
  - el avatar por defecto sale burdeos (captura `movil-13-perfil-vista`).
- Versión «v1.3» escrita a mano en dos lugares y desfasada respecto de los archivos (que van en v1.8/v1.9).
- No hay tipografía propia: se usa la fuente del sistema.

### 2.2 Estructura y navegación
- **El botón Atrás del celular saca de la app.** No hay rutas: `mostrarPantalla()` solo oculta y muestra divs.
- **El encabezado en celular ocupa 3 líneas** dentro de Inventario: nombre, rol, Menú, QR, v1.3 y Cerrar sesión (`movil-17`, `movil-27`).
- **Las pestañas se salen de la pantalla en celular** (Inventario y Admin), y la pestaña activa puede quedar oculta (`movil-33`).
- El título del encabezado se centra con un `<span style="width:60px">` vacío, así que queda descentrado.
- El menú principal es una lista de 5 tarjetas con emoji, sin jerarquía. «Registrar emergencia», la acción más importante, pesa lo mismo que «Mi perfil».
- La etiqueta «Registrar Guardia / Estadísticas» está mal: ahí no hay estadísticas.

### 2.3 Formularios
- **El parte de emergencia es una sola página larguísima** (unos 20 campos más máquinas y asistencia) y no muestra el avance (`movil-05-emergencia-llena`).
- Etiquetas mezcladas: algunas van arriba del campo y otras al costado («Hora inicio [campo]»), así que los anchos quedan disparejos (`movil-05`).
- Los filtros de fecha **no tienen etiqueta visible** (Admin Emergencias: dos «mm/dd/yyyy» seguidos, `movil-33`).
- En Guardia, las tarjetas de «Resto de integrantes» tienen los campos Pieza y Cama **sin etiqueta** (solo muestran «3» y «1»).
- En Emergencia, el buscador de Mando Compañía sigue visible después de elegir a alguien. En Guardia sí se oculta: es inconsistente.
- El editor admin de partes pide la asistencia y las unidades como **texto separado por `|`** en un textarea (`#apd_unidades`, `#apd_asistencia`). Es propenso a errores.
- **23 ventanas nativas** `alert()`, `confirm()` y `prompt()`.
- Validación poco clara: «Falta: Hora término» aparece como texto rojo suelto al final (`movil-08`).

### 2.4 Listas, tablas y datos
- **Admin Emergencias no tiene paginación:** con 252 partes la página mide unos 43.600 px en escritorio.
- El KPI «De prueba» siempre marca 0 con el filtro por defecto «Solo reales».
- En escritorio, el panel «Historial General» de Bitácora se rompe: los resultados quedan en una columna de unos 200 px con scroll interno (`escritorio-23`).
- Inventario: tres `<select>` apilados más un buscador ocupan toda la primera pantalla del celular antes de mostrar un solo ítem (`movil-17`).
- Textos con errores:
  - «27/11/2026 ·Citación», sin espacio;
  - «PDFSin archivo» y «PresentaciónSin archivo»;
  - «Creado en» muestra un timestamp ISO crudo;
  - Mando de compañía aparece solo como clave («225»);
  - en el ranking aparece «A 0 emergencia(s)» cuando hay empate;
  - faltan tildes en «Todas las maquinas» y «Todas las categorias».
- En el editor del parte, la barra fija de acciones ocupa cerca del 40 % de la pantalla del celular.

### 2.5 Código que vuelve frágil la UI
- 136 estilos inline (51 en el HTML y 85 en el JS), y HTML armado con strings gigantes de una línea.
- **Funciones definidas varias veces que se pisan entre sí:**
  - `mostrarAdminTab` está definida 2 veces en `portal.js`, de nuevo en `admin-panel.js`, y además `admin-estadisticas.js` la envuelve;
  - lo mismo pasa con `renderAdminEmergencias`, `marcarPruebaAdmin`, etc.
- Valores de `z-index` sin sistema (5, 6, 10, 10040, 10050).
- El modo oscuro está a medias: Auditoría usa colores fijos claros (`#f8f9fa`, `#fff`).
- Un margen inferior de 35 px añadido como parche en `.modal-botones`.

---

## 3. Identidad visual nueva

### 3.1 Principios
- **La app es azul y tiene marca propia.** La Compañía (negro, rojo y dorado del escudo) aparece solo como **acento y sello**, nunca como tema principal.
- **Sobria y profesional**, como una herramienta de servicio: tiene que leerse bien a las 3 AM y bajo el sol.
- **El celular manda:** pulgar primero, botones de 44 px o más, acciones importantes abajo.

### 3.2 Nombre y logo
- Nombre: **Portal Zweite**. Subtítulo opcional: «2ª Compañía · Germania».
- **Logo propio de la app:** un monograma «Z» o «PZ» dentro de un escudo geométrico simplificado, en azul con un detalle dorado. Haz 2 o 3 propuestas en el prototipo.
  - El escudo oficial **no** es el logo de la app.
  - El escudo oficial aparece **pequeño** en el login (sello «2ª Compañía de Bomberos Germania · Puerto Montt») y en «Acerca de».
- Ícono de la app (PWA y favicon) a partir del monograma.

### 3.3 Paleta de colores (tokens)

| Token | Hex | Uso |
|---|---|---|
| `azul-950` | `#071A33` | Fondo del modo oscuro y encabezados de mayor jerarquía |
| `azul-900` | `#0B2A52` | Sidebar y app bar en modo oscuro; texto sobre fondos claros de marca |
| `azul-800` | `#0F3A70` | Hover o pressed del botón primario |
| `azul-700` | `#14508F` | Primario oscuro, gradientes |
| **`azul-600`** | **`#1A64B4`** | **Primario** (botones, links, foco). Blanco sobre este color: unos 5,9:1 ✔ |
| `azul-500` | `#2F7DD1` | Primario en modo oscuro, gráficos |
| `azul-300` | `#93BFEE` | Bordes activos, ilustraciones |
| `azul-100` | `#E4EFFC` | Fondos de chips y selección |
| `azul-50` | `#F3F8FE` | Fondo de la app en modo claro |
| `oro-400` | `#F2C318` | **Acento de marca**: podio, insignias, el «2» del logo. Nunca como color de texto sobre blanco |
| `rojo-600` | `#C81E1E` | Emergencias activas, peligro, eliminar (viene del rojo del escudo, `#D31F20`) |
| `tinta-900` | `#111418` | Texto principal (viene del negro del escudo) |
| Neutros | escala `slate` de Tailwind | Superficies, bordes y texto secundario |
| Semánticos | éxito `#15803D` · aviso `#B45309` · peligro `#C81E1E` · info `azul-600` | |

- Gráficos: las series usan la escala azul más 3 o 4 colores categóricos que funcionen en ambos temas. Mantén **la misma asignación de color por máquina** (B-2, HX-2, H-2) y por categoría en toda la app.
- **Modo oscuro obligatorio** (la app actual ya lo tiene vía `prefers-color-scheme`), más un interruptor manual en Perfil.

### 3.4 Tipografía
- **Títulos:** *Barlow Semi Condensed* (600/700). Tiene estilo de rotulación de carro bomba y le da carácter a la app.
- **Texto e interfaz:** *Inter* (400/500/600), con `tabular-nums` en cifras, horas y kilómetros.
- Instala las fuentes con `@fontsource` para que funcionen sin internet. No uses Google Fonts en tiempo de ejecución.

### 3.5 Íconos e ilustraciones
- Íconos: **lucide-react**, en un solo estilo (trazo de 1,75). **Quita todos los emojis** de la interfaz.
- **Ilustraciones SVG propias**, en dos tonos de azul con un toque dorado, trazo limpio y estilo coherente. Mínimo:
  - login: carro bomba estilizado con skyline o cerros de Puerto Montt;
  - parte registrado: casco con un check;
  - estados vacíos: inventario vacío, sin partes, sin resultados de búsqueda, sin guardias;
  - error de conexión.
- Haz las ilustraciones como componentes React (SVG inline) para poder animarlas y que tomen los colores del tema.

### 3.6 Movimiento (animaciones)
Librería: **motion** (antes Framer Motion). Duraciones de 150 a 300 ms con curvas *ease-out*. **Respeta `prefers-reduced-motion`.**

| Momento | Animación |
|---|---|
| Cambio de pantalla | En celular, desliza horizontal (push/pop) según avance o retroceda; en escritorio, fundido con un leve desplazamiento |
| Listas | Entrada escalonada (`stagger` de 30 ms, máximo 12 ítems) |
| Bottom sheets y modales | En celular el modal sube desde abajo y se cierra arrastrando hacia abajo; en escritorio aparece con un escalado de 0.96 a 1 |
| Parte o guardia guardada | Check dibujado (path animado) más confeti azul y dorado sutil (una vez) |
| KPIs de estadísticas | Los números suben de 0 al valor al entrar en pantalla |
| Gráficos | Las barras y líneas se dibujan al aparecer |
| Botones | Escala 0.97 al presionar; spinner dentro del botón mientras guarda |
| Cargando | *Skeletons* con brillo en vez de textos «Cargando…» |
| Alerta de carga vencida | Pulso suave (ya existe; mantenlo, pero más sutil) |

---

## 4. Stack técnico

| Pieza | Elección | Motivo |
|---|---|---|
| Build | **Vite** | Simple y rápido; GitHub Pages sirve el `dist/` |
| UI | **React 18 + TypeScript** | |
| Estilos | **Tailwind CSS v4**, con tokens de §3.3 como `@theme` | |
| Componentes base | **Radix UI** (Dialog, DropdownMenu, Tabs, Select, Popover, Toast) o **shadcn/ui** con los estilos re-tematizados | Accesibilidad resuelta |
| Animación | **motion** | |
| Íconos | **lucide-react** | |
| Rutas | **React Router con `HashRouter`** | GitHub Pages no tiene reescritura de rutas; con hash, recargar no da 404 y el botón Atrás funciona |
| Datos | **@tanstack/react-query** sobre `@supabase/supabase-js` | Caché, reintentos, invalidación tras guardar |
| Formularios | **react-hook-form + zod** | Validación clara por campo |
| Gráficos | **Recharts**, o mantener los SVG propios portados a componentes | Tooltips y animación; **los cálculos no cambian** (§6.3) |
| PDF | Reusar **la lógica actual** de `parte-pdf.js` e `informe-pdf.js` portada a módulos TS, con jsPDF y autotable por npm | **El formato oficial del PDF no puede cambiar** |
| QR | `jsqr` (el mismo), en un componente | |
| PWA | `vite-plugin-pwa` | Se instala en el celular, con ícono y pantalla de carga [Opcional · confirmar el modo sin conexión; como mínimo, que se pueda instalar] |
| Pruebas | **Vitest** (lógica) + **Playwright** (e2e contra `docs/ui-mock`) | |

### 4.1 Estructura sugerida
```
/ (raíz del repo)
  index.html               ← entrada de Vite
  src/
    main.tsx, App.tsx, router.tsx
    api/                   ← UNA función tipada por RPC (ver §5.1), sin lógica de UI
    auth/                  ← sesión (token en sessionStorage, como hoy), permisos, adminMenus
    features/
      emergencia/  guardia/  perfil/  inventario/  admin/  estadisticas/
    components/ui/         ← sistema de diseño (Button, Field, Sheet, Tabs, DataTable, EmptyState, Skeleton, Avatar, Badge, KPI…)
    lib/                   ← fechas (zona America/Santiago), formatos es-CL, cálculos de estadísticas, PDF
    illustrations/
    styles/
  public/                  ← parte-fondo-1.jpg, parte-fondo-2.jpg, íconos PWA
  sql/                     ← mover aquí los *.sql de respaldo (sin modificarlos)
  docs/
  legacy/                  ← la app actual intacta, publicada en /legacy/ para poder volver atrás (§8)
```

---

## 5. Restricciones (no negociables)

1. **Backend sin cambios.** Usa exactamente las mismas RPC, parámetros y permisos. Si alguna mejora necesita una RPC nueva (por ejemplo, paginación en el servidor), **proponla primero** y no la apliques sin aprobación.
2. **Paridad funcional completa:** todo lo de la checklist §7 tiene que seguir funcionando.
3. **Los permisos se mantienen igual:**
   - `permisos_rol` controla las pestañas de inventario: `puede_ver`, `puede_agregar_eliminar_material`, `acceso_panel_usuarios`, `puede_editar_basico`, `puede_editar_bitacora`, `puede_cambiar_uid_maquina`, `puede_ver_contrasenas`;
   - `adminMenus` controla los menús del panel (`estadisticas`, `emergencias`, `guardias`, `auditoria`). «Personal» es solo para el Administrador de sistema;
   - la vista «Asistencia por llamado» de Estadísticas es **de solo lectura**.
4. **El PDF del parte y el informe de ayudantía deben salir iguales**: mismo layout, mismas casillas X y mismos fondos.
5. **Fechas y horas siempre en `America/Santiago`** y formato chileno (dd-mm-aaaa, 24 h). Los inputs de hora no pueden mostrar AM/PM.
6. La sesión sigue en `sessionStorage` (al cerrar el navegador se cierra la sesión, como hoy).
7. Textos en español de Chile, con tildes correctas y tono claro y respetuoso, sin jerga técnica.

### 5.1 RPC a cubrir en `src/api/`
`login`, `cerrar_sesion`, `obtener_datos_iniciales`, `cambiar_contrasena`, `agregar_material`, `editar_material_basico`, `mover_material`, `eliminar_material`, `set_foto_material`, `cambiar_requiere_carga`, `registrar_bitacora`, `obtener_historial_bitacora`, `obtener_todas_las_bitacoras`, `listar_usuarios`, `agregar_usuario`, `editar_usuario`, `eliminar_usuario`, `obtener_auditoria_sistema`, `pd_directorio`, `pd_emergencias_del_dia`, `pd_guardar_emergencia`, `pd_actualizar_pdf`, `pd_payload_pdf`, `pd_obtener_guardia`, `pd_guardar_guardia`, `pd_perfil`, `pd_ranking_asistencia`, `pd_set_foto_perfil`, `pd_admin_menus_de`, `pd_admin_menus_usuarios`, `pd_admin_set_menus`, `pd_admin_emergencias`, `pd_admin_obtener_parte`, `pd_admin_guardar_parte`, `pd_admin_eliminar_parte`, `pd_admin_marcar_prueba`, `pd_admin_guardias`, `pd_admin_auditoria`, `pd_admin_stats_datos`, `pd_stats_ver_parte`.

Además:
- el canal Realtime `cambios-inventario-global`;
- Supabase Storage para las fotos (bucket `fotos-materiales`);
- la llamada al Apps Script que guarda el PDF en Drive (`APPS_SCRIPT_URL`).

Saca los tipos de las respuestas de `docs/ui-mock/rpc.js` y del código actual.

---

## 6. Diseño pantalla por pantalla

### 6.1 Esqueleto de la app
- **Celular:**
  - App bar compacta de 56 px: botón atrás (cuando corresponde), título de la sección y avatar del usuario. El avatar abre un menú con nombre, rol, versión, tema y cerrar sesión.
  - **Barra inferior** con 4 destinos: *Inicio*, *Guardia*, *Inventario* y *Perfil*.
  - Botón central destacado **«Emergencia»**, rojo con ícono de sirena, que abre el asistente de parte.
  - *Admin* aparece como destino extra o dentro de Inicio, solo si hay permisos.
- **Escritorio (≥1024 px):** **sidebar** fija a la izquierda con logo, navegación, usuario abajo y contenido centrado (máx. 1200 px; formularios máx. 720 px).
- Subpestañas (Inventario, Admin, Estadísticas): en celular, **control segmentado con scroll y sombra que indica que hay más**, y la pestaña activa siempre a la vista (scrollIntoView). En escritorio, tabs normales.
- **Toasts** en lugar de `alert()`. **Diálogos de confirmación propios** en lugar de `confirm()`, con el botón destructivo en rojo.
- Rutas con hash, por ejemplo `#/emergencia`, `#/inventario/mapa`, `#/admin/estadisticas/llamados`. Atrás y adelante funcionan y los links se pueden compartir.

### 6.2 Pantallas
1. **Login.**
   - Fondo con degradado azul-900 → azul-700 y la ilustración del carro; tarjeta blanca con el logo de la app; sello pequeño del escudo abajo.
   - Campos con etiqueta y botón para mostrar la contraseña.
   - El error aparece en línea con un sacudón suave.
   - El botón Ingresar muestra un spinner mientras valida.
2. **Inicio** (reemplaza al menú):
   - saludo con nombre y fecha;
   - tarjeta destacada «Registrar emergencia»;
   - accesos a Guardia de hoy (muestra si ya está creada, con un chip «Diurna/Nocturna · creada por X»), Inventario (con un contador de **alertas de carga vencida** si las hay) y Perfil (con la posición en el ranking del mes);
   - acceso a Panel admin, si hay permisos.
3. **Registrar emergencia: asistente por pasos**, con barra de progreso arriba y botones Atrás/Siguiente fijos abajo:
   1. *Cuándo y mando:* fecha, hora de inicio y de término, Mando CBPM y Mando Compañía. Al elegir a alguien se muestra un chip con avatar y se oculta el buscador.
   2. *Lugar y acto:* tipo de acto (sugerencias de códigos), dirección, ciudad, propietario/encargado con RUT y contacto.
   3. *Material mayor:* tarjetas por máquina (B-2, HX-2, H-2) que se marcan; al marcar una se despliegan conductor, km, bomba interna y material menor con chips. Debajo van las máquinas concurrentes como chips.
   4. *Asistencia:* buscador de personas con lista por categoría (activos, honorarios, canjes, aspirantes), chips con avatar y contador.
   5. *Revisar y enviar:* resumen con un botón «editar» por sección. Al enviar se muestra una animación de progreso: «Guardando → Generando PDF → Listo».
   - La validación es **por paso y por campo**: no se puede avanzar si faltan datos y el mensaje aparece bajo el campo.
   - [Opcional · confirmar] Guardar un borrador local para no perder datos si se cierra la pestaña.
4. **Parte registrado:**
   - ilustración más check animado, resumen y link al PDF;
   - si falló el PDF, un estado claro de error con «Reintentar»;
   - el aviso de cerrar sesión se mantiene, rediseñado como tarjeta de aviso (ámbar, con ícono de candado);
   - botones «Cerrar sesión» (primario) y «Volver al inicio».
5. **Registrar guardia:**
   - encabezado con fecha y control segmentado Diurna/Nocturna;
   - aviso si se está editando una guardia existente;
   - las emergencias del día van como tarjetas que se pueden marcar;
   - **Jefe de guardia** y **Conductor** en tarjetas propias;
   - el resto de los integrantes como lista con avatar. **Pieza y Cama se eligen con selectores de botones pequeños etiquetados** (1–3 y 1–4), además de Turno y Observación;
   - acciones «Seleccionar todos» y «Limpiar»;
   - botón Guardar fijo abajo.
6. **Mi perfil:**
   - cabecera con avatar grande (con botón de cámara), nombre, clave y rol;
   - selector de período (Mes actual / Año) como control segmentado;
   - **podio rediseñado** sin el look «Fórmula 1»: tres pedestales con avatares, oro/plata/bronce en dorado `oro-400`, plata y bronce sobrios, y animación de entrada;
   - ranking como lista con barra de progreso, la fila propia resaltada y «Tú»; en caso de empate se dice «Empatado con …» en vez de «A 0 emergencia(s)»;
   - tarjetas de guardias diurnas y nocturnas;
   - «Cambiar contraseña» se mueve a **Ajustes** (dentro del menú del avatar), junto con el tema.
7. **Inventario:**
   - **Mapa del carro:** silueta SVG del carro (vista lateral) con compartimentos que se pueden tocar (G1–G6, cabina, techo, GR). Lleva un selector de máquina con chips. Al tocar un compartimento se abre un bottom sheet con su inventario y bitácora.
   - **Lista:** buscador arriba y **filtros como chips** (máquina, categoría, cortina) que abren selectores. Ítems con foto, nombre, UID y ubicación, y un punto de estado con texto (operativo/no operativo). Se agrupan por categoría con encabezados fijos.
   - **Ficha del ítem** en bottom sheet: foto grande, datos, acciones (editar, mover, bitácora, historial) según permisos.
   - **Bitácora:** lista y registro en sheet; corrige el panel «Historial general» que hoy se rompe en escritorio.
   - **Niveles de carga:** tarjetas con barra animada; vencido en rojo y por vencer en ámbar, ordenadas por urgencia.
   - **Agregar**, **Usuarios** y **Auditoría:** formularios y listas con el mismo sistema de diseño. Usuarios va en tabla en escritorio y tarjetas en celular. Las contraseñas solo se ven con permiso, como hoy.
   - **Escáner QR:** pantalla completa con marco animado.
8. **Panel admin · Emergencias:**
   - filtros con **etiquetas visibles** («Desde», «Hasta») en un panel que se puede plegar;
   - **paginación o carga incremental** de 20 en 20 (en el cliente, con los datos que ya llegan);
   - KPIs correctos: «De prueba» se cuenta sobre el total, no solo sobre lo filtrado;
   - en escritorio, tabla con acciones por fila; en celular, tarjetas.
9. **Editor de parte (admin):**
   - pantalla completa en celular y modal ancho en escritorio, con **las mismas secciones del asistente**;
   - **unidades y asistencia con controles visuales** (tarjetas de máquina y buscador de personas), sin texto con `|`;
   - horas en 24 h; «Creado en» con formato legible; Mando de compañía con nombre y clave;
   - barra de acciones compacta.
10. **Admin · Guardias, Auditoría y Personal:** mismo patrón de lista, filtro y detalle. En Auditoría, el diff «antes/después» se muestra como **tabla de campos cambiados** resaltados, no como JSON.
11. **Estadísticas:**
    - filtros en un panel plegable (en celular, un sheet «Filtros (3)»);
    - las secciones son subpestañas;
    - KPIs con contador animado, gráficos con tooltip y la misma paleta por máquina y categoría;
    - tablas con orden, búsqueda y CSV;
    - **Asistencia por llamado** se mantiene **de solo lectura**: copiar lista, CSV, ficha y PDF.
    - **Los cálculos no cambian:** porta `prep()`, `filtrar()`, `cubetas()` y los agregados de `admin-estadisticas.js` a `lib/estadisticas.ts` **sin alterar la lógica**, con pruebas que comparen los resultados con la versión actual usando los datos del mock.

### 6.3 Estados obligatorios en cada pantalla
Cargando (skeleton), vacío (ilustración, texto y acción), error (mensaje humano y botón «Reintentar») y sin conexión (banner).

---

## 7. Checklist de paridad funcional (todo debe pasar)

- [ ] Login y logout. La sesión se recupera al recargar (`sessionStorage`) y se valida con `obtener_datos_iniciales`.
- [ ] Menús visibles según permisos y `adminMenus`. Se refrescan al abrir el panel admin.
- [ ] Emergencia completa:
  - [ ] mando;
  - [ ] máquinas con conductor, km, bomba interna y material menor;
  - [ ] máquinas concurrentes;
  - [ ] asistencia por categoría;
  - [ ] guardado;
  - [ ] generación del PDF y envío a Apps Script / Drive (`pd_actualizar_pdf`);
  - [ ] pantalla final con aviso de cierre de sesión.
- [ ] Guardia:
  - [ ] cargar la existente o crear una nueva;
  - [ ] emergencias del día;
  - [ ] jefe y conductor;
  - [ ] integrantes con pieza, cama, turno y observación;
  - [ ] seleccionar o limpiar todos;
  - [ ] guardar.
- [ ] Perfil:
  - [ ] foto (con recorte cuadrado);
  - [ ] ranking por mes y año;
  - [ ] podio;
  - [ ] guardias;
  - [ ] cambio de contraseña.
- [ ] Inventario:
  - [ ] mapa;
  - [ ] lista y filtros;
  - [ ] editar (respetando cada permiso);
  - [ ] mover entre máquinas;
  - [ ] eliminar;
  - [ ] foto con cámara o archivo;
  - [ ] requiere carga;
  - [ ] bitácora y su historial;
  - [ ] historial global;
  - [ ] niveles de carga;
  - [ ] agregar;
  - [ ] usuarios (crear, editar, ver/ocultar contraseña);
  - [ ] auditoría con filtros;
  - [ ] QR;
  - [ ] Realtime.
- [ ] Admin:
  - [ ] partes: filtros, ver y editar ficha completa, marcar prueba, eliminar con confirmación;
  - [ ] PDF: ver, descargar, regenerar y guardar en Drive (solo admin);
  - [ ] guardias;
  - [ ] auditoría;
  - [ ] personal, con menús delegables.
- [ ] Estadísticas:
  - [ ] todas las secciones y filtros;
  - [ ] informe PDF de ayudantía;
  - [ ] imprimir;
  - [ ] CSV;
  - [ ] asistencia por llamado (solo lectura).

---

## 8. Publicación en GitHub Pages

1. Agrega un workflow `.github/workflows/deploy.yml` que haga `npm ci && npm run build` y publique `dist/` con `actions/deploy-pages`.
2. En Vite, usa `base: '/PortalZweite/'`, salvo que haya dominio propio: **confírmalo con Matías**.
3. **Paso manual de Matías:** en GitHub → Settings → Pages → *Source* hay que elegir **«GitHub Actions»**. Hoy se publica directo desde la rama. Explícaselo paso a paso cuando llegue el momento.
4. Configuración: pasa `SUPABASE_URL`, `SUPABASE_KEY` (clave anónima, ya es pública) y `APPS_SCRIPT_URL` a variables `VITE_*`, con un `.env.example`.
5. **Plan para volver atrás:** copia la app actual sin cambios a `legacy/` y publícala en `/legacy/` durante el primer mes, por si algo falla en servicio.
6. La versión sale de `package.json` y se muestra en el menú del avatar. Elimina el «v1.3» escrito a mano.

---

## 9. Fases de ejecución

| Fase | Entregable | Criterio de aceptación |
|---|---|---|
| **0** | Artifact prototipo (§0) | Aprobación explícita de Matías |
| 1 | Proyecto Vite, tokens, fuentes, sistema de diseño (componentes de `components/ui`) y layout (app bar, barra inferior, sidebar, rutas) | Storybook o una página `#/_ui` que muestre todos los componentes en claro y oscuro |
| 2 | Capa `api/` tipada, sesión y permisos | Login y logout funcionando contra el mock y contra Supabase real |
| 3 | Emergencia, parte registrado y Guardia | Checklist §7 de esas pantallas; PDF del parte idéntico al actual con el mismo payload (comparar páginas renderizadas) |
| 4 | Perfil e Inventario completo | Checklist §7 |
| 5 | Admin y Estadísticas | Checklist §7; pruebas de `lib/estadisticas.ts` iguales a las de la versión actual |
| 6 | PWA, deploy, `legacy/`, pruebas e2e en celular y escritorio, revisión de accesibilidad | Lighthouse ≥ 90 en Accesibilidad y Buenas prácticas; sin errores en consola; Playwright verde |

Es **una sola entrega** (decisión de Matías: reescritura de una vez), en la rama de trabajo, con commits por fase. Matías revisa antes de mezclar a `main`.

### Accesibilidad mínima
- Contraste AA.
- Foco visible en azul.
- Áreas táctiles de 44 px o más.
- Etiquetas en todos los campos.
- Navegación con teclado en modales y menús.
- `aria-live` para toasts y errores.
- Que funcione con zoom al 200 %.

---

## 10. Bugs actuales que deben quedar corregidos en la versión nueva
1. El botón Atrás del celular sale de la app.
2. El encabezado de Inventario ocupa 3 líneas en celular.
3. Las pestañas se salen de la pantalla y la activa queda oculta.
4. Historial general de Bitácora roto en escritorio.
5. Admin Emergencias sin paginación.
6. KPI «De prueba» siempre en 0.
7. Espacios faltantes («·Citación», «PDFSin archivo»).
8. «Creado en» con timestamp ISO.
9. Mando de compañía solo con clave.
10. Horas en AM/PM en el editor.
11. Pieza y Cama sin etiqueta.
12. Empate «A 0 emergencia(s)».
13. Buscador de Mando visible después de elegir a alguien.
14. Barra de acciones del editor demasiado alta en celular.
15. Tildes faltantes en textos de filtros.
16. Restos de colores burdeos (foco, modo oscuro, avatar).
17. Modo oscuro roto en Auditoría.
18. Botón cerrar (✕) sin contraste en modales.

---

## 11. Fuera de alcance, pero hay que avisarle a Matías (no cambiarlo sin aprobación)
- `config.js` expone `APPS_SCRIPT_SECRET` en el navegador. Cualquiera que abra la página lo puede ver. Conviene moverlo a una Edge Function o RPC.
- `listar_usuarios` devuelve contraseñas en texto plano al navegador, y las contraseñas parecen guardarse sin hash. Conviene migrar a hash (`pgcrypto`) y dejar de enviarlas.
- La paginación real de partes en el servidor (hoy `pd_admin_emergencias` trae hasta 500) requeriría una RPC nueva.
