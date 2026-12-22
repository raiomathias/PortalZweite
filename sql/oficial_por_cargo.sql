-- «Oficial» automático: quien tiene hoy un cargo operativo (Claves radiales) recibe el permiso y el rol «Oficial»,
-- y los pierde solo cuando termina su período (00:00 de Chile). Se calcula por fecha en cada consulta: no hay que
-- cambiar nada a mano en Personal ni en Roles. Requiere cargos_periodos.sql.
--
--   _pd_es_oficial          tiene hoy un cargo operativo
--   _pd_permiso_de          permiso efectivo: «Oficial» por el cargo, o el de su ficha. Nunca quita nada: si el de la
--                           ficha permite algo que «Oficial» no (ej. Administrador de sistema), se queda con ese
--   _pd_oficial_al_cargo    el «Oficial» puesto a mano a un titular vigente pasa a depender del cargo (ficha: Voluntario)
--   rol_oficial (columna)   se elimina: ya no es una opción por asignación. p_rol_oficial queda sin efecto, solo para
--                           que la versión anterior del portal siga guardando mientras se publica la nueva

CREATE OR REPLACE FUNCTION public._pd_es_oficial(p_usuario text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM pd_cargo_asignaciones a JOIN pd_cargos c ON c.clave = a.cargo
    WHERE a.usuario = p_usuario AND c.categoria = 'operativo'
      AND a.desde <= _pd_hoy_chile() AND (a.hasta IS NULL OR a.hasta >= _pd_hoy_chile()))
$function$;

CREATE OR REPLACE FUNCTION public._pd_permiso_de(p_usuario text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN _pd_es_oficial(u.usuario) AND EXISTS (SELECT 1 FROM permisos_rol o WHERE o.rol = 'Oficial'
      AND NOT EXISTS (SELECT 1 FROM permisos_rol b, jsonb_each(to_jsonb(b)) k
                       WHERE b.rol = u.permisos AND k.value = 'true'::jsonb AND to_jsonb(o)->k.key IS DISTINCT FROM 'true'::jsonb))
    THEN 'Oficial' ELSE u.permisos END
  FROM usuarios u WHERE u.usuario = p_usuario
$function$;

CREATE OR REPLACE FUNCTION public._pd_oficial_al_cargo(p_sesion jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  WITH antes AS (
    SELECT u.usuario, u.nombre_persona, u.permisos, u.roles FROM usuarios u
     WHERE _pd_es_oficial(u.usuario) AND (u.permisos = 'Oficial' OR 'oficial' = ANY (coalesce(u.roles, '{}'))) FOR UPDATE
  ), upd AS (
    UPDATE usuarios u SET permisos = CASE WHEN u.permisos = 'Oficial' THEN 'Voluntario' ELSE u.permisos END,
           roles = array_remove(coalesce(u.roles, '{}'), 'oficial')
      FROM antes a WHERE a.usuario = u.usuario RETURNING u.usuario, u.permisos, u.roles
  )
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  SELECT now(), 'cargo', 'oficial_por_cargo', a.usuario, p_sesion->>'usuario', coalesce(p_sesion->>'nombre', 'Sistema'),
         jsonb_build_object('persona', a.nombre_persona, 'permisos', a.permisos, 'roles', to_jsonb(a.roles)),
         jsonb_build_object('persona', a.nombre_persona, 'permisos', d.permisos, 'roles', to_jsonb(d.roles))
    FROM upd d JOIN antes a ON a.usuario = d.usuario;
END $function$;

revoke execute on function public._pd_es_oficial(text) from public, anon, authenticated;
revoke execute on function public._pd_permiso_de(text) from public, anon, authenticated;
revoke execute on function public._pd_oficial_al_cargo(jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public._validar_sesion(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v jsonb;
BEGIN
  SELECT jsonb_build_object('usuario', u.usuario, 'clave', u.usuario, 'nombre', u.nombre_persona, 'permisos', _pd_permiso_de(u.usuario))
    INTO v
    FROM sesiones s JOIN usuarios u ON u.usuario = s.usuario
   WHERE s.token = p_token AND s.expira_en > now();
  IF v IS NULL THEN RAISE EXCEPTION 'Sesión inválida o expirada'; END IF;
  PERFORM set_config('pz.actor', coalesce(v->>'nombre', '') || ' (' || (v->>'usuario') || ')', true);
  RETURN v;
END $function$;

CREATE OR REPLACE FUNCTION public.login(p_usuario text, p_contrasena text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_u usuarios; v_token uuid;
BEGIN
  DELETE FROM sesiones WHERE expira_en < now() - interval '1 day';
  SELECT * INTO v_u FROM usuarios WHERE usuario = btrim(p_usuario);
  IF NOT FOUND OR v_u.contrasena IS DISTINCT FROM p_contrasena THEN
    RAISE EXCEPTION 'Usuario o contraseña incorrectos';
  END IF;
  v_token := gen_random_uuid();
  INSERT INTO sesiones (token, usuario, permisos, expira_en) VALUES (v_token, v_u.usuario, _pd_permiso_de(v_u.usuario), now() + interval '8 hours');
  RETURN jsonb_build_object('token', v_token, 'nombre', v_u.nombre_persona, 'permisos', _pd_permiso_de(v_u.usuario));
END $function$;

CREATE OR REPLACE FUNCTION public.pd_activar_cuenta(p_codigo text, p_contrasena text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_inv invitaciones; v_u usuarios; v_token uuid; v_letras text; v_partes text[]; v_n int;
BEGIN
  SELECT * INTO v_inv FROM invitaciones
   WHERE codigo_hash = _inv_hash(p_codigo) AND usado_en IS NULL AND expira_en > now() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Esta invitación no es válida, ya se usó o venció. Pide una nueva al administrador.'; END IF;
  SELECT * INTO v_u FROM usuarios WHERE usuario = v_inv.usuario;

  IF p_contrasena IS NULL OR length(p_contrasena) < 8 THEN RAISE EXCEPTION 'La contraseña debe tener al menos 8 caracteres.'; END IF;
  v_letras := regexp_replace(lower(unaccent(p_contrasena)), '[^a-z0-9]', '', 'g');
  IF v_letras = regexp_replace(lower(unaccent(v_u.usuario)), '[^a-z0-9]', '', 'g') THEN
    RAISE EXCEPTION 'La contraseña no puede ser tu clave de voluntario.';
  END IF;
  v_partes := ARRAY(SELECT p FROM regexp_split_to_table(lower(unaccent(v_u.nombre_persona)), '[^a-z]+') p WHERE length(p) >= 3);
  v_n := coalesce(array_length(v_partes, 1), 0);
  IF v_n >= 2 AND position(v_partes[1] IN v_letras) > 0
     AND EXISTS (SELECT 1 FROM unnest(v_partes[2:v_n]) a WHERE position(a IN v_letras) > 0) THEN
    RAISE EXCEPTION 'No uses tu nombre y apellido como contraseña: es fácil de adivinar.';
  END IF;
  IF v_letras ~ '^(0123456789|12345678|123456789|87654321|11111111|00000000|password|contrasena|bomberos|germania|segunda|zweite|portalzweite)' THEN
    RAISE EXCEPTION 'Esa contraseña es muy fácil de adivinar. Elige otra.';
  END IF;

  UPDATE usuarios SET contrasena = p_contrasena WHERE usuario = v_u.usuario;
  UPDATE invitaciones SET usado_en = now() WHERE codigo_hash = v_inv.codigo_hash;
  DELETE FROM sesiones WHERE usuario = v_u.usuario;
  v_token := gen_random_uuid();
  INSERT INTO sesiones (token, usuario, permisos, expira_en) VALUES (v_token, v_u.usuario, _pd_permiso_de(v_u.usuario), now() + interval '8 hours');
  INSERT INTO auditoria_pd (entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES ('usuario', 'activar_cuenta', v_u.usuario, v_u.usuario, v_u.nombre_persona, NULL, jsonb_build_object('invitacion_creada', v_inv.creado_en));
  RETURN jsonb_build_object('token', v_token, 'nombre', v_u.nombre_persona, 'permisos', _pd_permiso_de(v_u.usuario));
END $function$;

CREATE OR REPLACE FUNCTION public._pd_roles_de(p_usuario text)
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(array_agg(DISTINCT x.rol ORDER BY x.rol), '{}') FROM (
    SELECT unnest(COALESCE(u.roles, '{}')) AS rol FROM usuarios u WHERE u.usuario = p_usuario
    UNION
    SELECT 'oficial' WHERE _pd_es_oficial(p_usuario)
  ) x
$function$;

CREATE OR REPLACE FUNCTION public._pd_permisos_de(p_usuario text)
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH base AS (
    SELECT unnest(COALESCE(u.admin_menus, '{}')) p FROM usuarios u WHERE u.usuario = p_usuario
    UNION
    SELECT unnest(COALESCE(pr.admin_menus, '{}')) FROM usuarios u JOIN permisos_rol pr ON pr.rol IN (u.permisos, _pd_permiso_de(u.usuario)) WHERE u.usuario = p_usuario
    UNION
    SELECT unnest(r.permisos) FROM usuarios u JOIN pd_roles r ON r.rol = ANY (public._pd_roles_de(u.usuario)) WHERE u.usuario = p_usuario
  ), ext AS (
    SELECT p FROM base
    UNION SELECT 'emergencias' FROM base WHERE p = 'emergencias_editar'
    UNION SELECT 'preselecciones' FROM base WHERE p = 'preselecciones_todas'
  )
  SELECT COALESCE(array_agg(DISTINCT p ORDER BY p), '{}') FROM ext
$function$;

CREATE OR REPLACE FUNCTION public.pd_cargos(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM _pd_actor(p_token);
  RETURN jsonb_build_object(
    'cargos', COALESCE((SELECT jsonb_agg(jsonb_build_object('clave', c.clave, 'nombre', c.nombre, 'orden', c.orden, 'categoria', c.categoria) ORDER BY c.orden, c.clave) FROM pd_cargos c), '[]'::jsonb),
    'asignaciones', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'cargo', a.cargo, 'usuario', a.usuario, 'nombre', u.nombre_persona, 'desde', a.desde, 'hasta', a.hasta) ORDER BY a.cargo, a.desde DESC)
                              FROM pd_cargo_asignaciones a LEFT JOIN usuarios u ON u.usuario = a.usuario), '[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_cargo_guardar(p_token uuid, p_clave_original text, p_clave text, p_nombre text, p_orden integer, p_categoria text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb; v_antes jsonb; v_clave text := btrim(coalesce(p_clave, '')); v_nombre text := btrim(coalesce(p_nombre, ''));
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  IF v_clave = '' THEN RAISE EXCEPTION 'Escribe la clave radial del cargo'; END IF;
  IF v_nombre = '' THEN RAISE EXCEPTION 'Escribe el nombre del cargo'; END IF;
  IF p_categoria IS NOT NULL AND p_categoria NOT IN ('operativo', 'administrativo') THEN RAISE EXCEPTION 'Categoría no válida'; END IF;
  IF EXISTS (SELECT 1 FROM usuarios WHERE usuario = v_clave) THEN
    RAISE EXCEPTION 'La clave % ya es la clave de voluntario de %', v_clave, (SELECT nombre_persona FROM usuarios WHERE usuario = v_clave);
  END IF;
  IF nullif(btrim(coalesce(p_clave_original, '')), '') IS NULL THEN
    IF EXISTS (SELECT 1 FROM pd_cargos WHERE clave = v_clave) THEN RAISE EXCEPTION 'Ya existe un cargo con la clave %', v_clave; END IF;
    INSERT INTO pd_cargos(clave, nombre, orden, categoria) VALUES (v_clave, v_nombre, coalesce(p_orden, 0), coalesce(p_categoria, 'operativo'));
  ELSE
    SELECT to_jsonb(c) INTO v_antes FROM pd_cargos c WHERE clave = p_clave_original;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'No existe el cargo %', p_clave_original; END IF;
    IF v_clave <> p_clave_original AND EXISTS (SELECT 1 FROM pd_cargos WHERE clave = v_clave) THEN RAISE EXCEPTION 'Ya existe un cargo con la clave %', v_clave; END IF;
    UPDATE pd_cargos SET clave = v_clave, nombre = v_nombre, orden = coalesce(p_orden, orden), categoria = coalesce(p_categoria, categoria) WHERE clave = p_clave_original;
  END IF;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', CASE WHEN v_antes IS NULL THEN 'crear_cargo' ELSE 'editar_cargo' END, v_clave, v_s->>'usuario', v_s->>'nombre', v_antes,
          (SELECT jsonb_build_object('clave', c.clave, 'nombre', c.nombre, 'orden', c.orden, 'categoria', c.categoria) FROM pd_cargos c WHERE c.clave = v_clave));
  PERFORM _pd_oficial_al_cargo(v_s);
  RETURN jsonb_build_object('ok', true, 'clave', v_clave);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_asignacion_guardar(p_token uuid, p_id bigint, p_cargo text, p_usuario text, p_desde date, p_hasta date, p_rol_oficial boolean DEFAULT NULL::boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb; v_antes jsonb; v_id bigint; v_choque record;
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  IF NOT EXISTS (SELECT 1 FROM pd_cargos WHERE clave = p_cargo) THEN RAISE EXCEPTION 'No existe el cargo %', p_cargo; END IF;
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE usuario = p_usuario) THEN RAISE EXCEPTION 'No existe la persona %', p_usuario; END IF;
  IF p_desde IS NULL THEN RAISE EXCEPTION 'Indica desde qué fecha tiene el cargo'; END IF;
  IF p_hasta IS NOT NULL AND p_hasta < p_desde THEN RAISE EXCEPTION 'La fecha «hasta» no puede ser anterior a «desde»'; END IF;
  -- Titular nuevo y vigente: el período abierto anterior del cargo termina el día antes.
  IF p_id IS NULL AND p_hasta IS NULL THEN
    WITH c AS (
      UPDATE pd_cargo_asignaciones SET hasta = p_desde - 1 WHERE cargo = p_cargo AND hasta IS NULL AND desde < p_desde RETURNING *
    )
    INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
    SELECT now(), 'cargo', 'editar_asignacion', p_cargo, v_s->>'usuario', v_s->>'nombre', to_jsonb(c) || jsonb_build_object('hasta', NULL), to_jsonb(c) FROM c;
  END IF;
  SELECT a.desde, a.hasta, u.nombre_persona INTO v_choque FROM pd_cargo_asignaciones a LEFT JOIN usuarios u ON u.usuario = a.usuario
   WHERE a.cargo = p_cargo AND a.id IS DISTINCT FROM p_id
     AND daterange(a.desde, a.hasta, '[]') && daterange(p_desde, p_hasta, '[]') LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Ese período se cruza con el de % (%)', v_choque.nombre_persona,
      'desde ' || to_char(v_choque.desde, 'DD-MM-YYYY') || coalesce(' hasta ' || to_char(v_choque.hasta, 'DD-MM-YYYY'), ', vigente');
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO pd_cargo_asignaciones(cargo, usuario, desde, hasta, creado_por) VALUES (p_cargo, p_usuario, p_desde, p_hasta, v_s->>'usuario') RETURNING id INTO v_id;
  ELSE
    SELECT to_jsonb(a) INTO v_antes FROM pd_cargo_asignaciones a WHERE id = p_id;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'La asignación ya no existe'; END IF;
    UPDATE pd_cargo_asignaciones SET cargo = p_cargo, usuario = p_usuario, desde = p_desde, hasta = p_hasta WHERE id = p_id;
    v_id := p_id;
  END IF;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', CASE WHEN p_id IS NULL THEN 'asignar_cargo' ELSE 'editar_asignacion' END, p_cargo, v_s->>'usuario', v_s->>'nombre', v_antes,
          jsonb_build_object('cargo', p_cargo, 'usuario', p_usuario, 'desde', p_desde, 'hasta', p_hasta));
  PERFORM _pd_oficial_al_cargo(v_s);
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_periodo_guardar(p_token uuid, p_desde date, p_hasta date, p_titulares jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb; v_hoy date := _pd_hoy_chile(); v_cargos text[]; v_antes jsonb; v_despues jsonb; v_malo text;
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  IF p_desde IS NULL OR p_desde <= v_hoy THEN RAISE EXCEPTION 'El próximo período debe empezar después de hoy'; END IF;
  IF p_hasta IS NOT NULL AND p_hasta < p_desde THEN RAISE EXCEPTION 'La fecha «hasta» no puede ser anterior a «desde»'; END IF;
  IF jsonb_typeof(p_titulares) IS DISTINCT FROM 'array' OR jsonb_array_length(p_titulares) = 0 THEN RAISE EXCEPTION 'Define al menos un cargo'; END IF;
  SELECT array_agg(t->>'cargo') INTO v_cargos FROM jsonb_array_elements(p_titulares) t;
  IF cardinality(v_cargos) <> (SELECT count(DISTINCT x) FROM unnest(v_cargos) x) THEN RAISE EXCEPTION 'Hay un cargo repetido o sin clave'; END IF;
  SELECT x INTO v_malo FROM unnest(v_cargos) x WHERE NOT EXISTS (SELECT 1 FROM pd_cargos c WHERE c.clave = x) LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'No existe el cargo %', v_malo; END IF;
  SELECT t->>'usuario' INTO v_malo FROM jsonb_array_elements(p_titulares) t
   WHERE t->>'usuario' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.usuario = t->>'usuario') LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'No existe la persona %', v_malo; END IF;

  LOCK TABLE pd_cargo_asignaciones IN SHARE ROW EXCLUSIVE MODE;
  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.cargo, a.desde), '[]'::jsonb) INTO v_antes
    FROM pd_cargo_asignaciones a WHERE a.cargo = ANY (v_cargos) AND (a.hasta IS NULL OR a.hasta >= v_hoy);

  PERFORM _pd_oficial_al_cargo(v_s);
  DELETE FROM pd_cargo_asignaciones WHERE cargo = ANY (v_cargos) AND desde > v_hoy;
  -- Los titulares de hoy siguen hasta el día antes del cambio.
  UPDATE pd_cargo_asignaciones SET hasta = p_desde - 1 WHERE cargo = ANY (v_cargos) AND desde <= v_hoy AND (hasta IS NULL OR hasta >= v_hoy);
  INSERT INTO pd_cargo_asignaciones(cargo, usuario, desde, hasta, creado_por)
  SELECT c.clave, t->>'usuario', p_desde, p_hasta, v_s->>'usuario'
    FROM jsonb_array_elements(p_titulares) t JOIN pd_cargos c ON c.clave = t->>'cargo' WHERE t->>'usuario' IS NOT NULL;

  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.cargo, a.desde), '[]'::jsonb) INTO v_despues
    FROM pd_cargo_asignaciones a WHERE a.cargo = ANY (v_cargos) AND (a.hasta IS NULL OR a.hasta >= v_hoy);
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', 'preparar_periodo', to_char(p_desde, 'DD-MM-YYYY'), v_s->>'usuario', v_s->>'nombre',
          jsonb_build_object('asignaciones', v_antes), jsonb_build_object('asignaciones', v_despues));
  RETURN jsonb_build_object('ok', true);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_stats_datos(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v jsonb;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'estadisticas');
  SELECT jsonb_build_object(
    'partes', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'c', p.codigo, 'f', p.fecha_inicio, 'hi', to_char(p.hora_inicio,'HH24:MI'),
        'ht', to_char(p.hora_termino,'HH24:MI'), 't', p.tipo_acto, 'd', p.direccion,
        'm', COALESCE(to_jsonb(p.material_mayor), '[]'::jsonb), 'p', p.es_prueba, 'x', (p.legacy->>'origen') = 'excel_2026',
        'r', p.reportado_por,
        'u', COALESCE((SELECT jsonb_agg(jsonb_build_array(un.unidad, un.conductor) ORDER BY un.id) FROM public.partes_unidades un WHERE un.parte_id = p.id), '[]'::jsonb),
        'a', COALESCE((SELECT jsonb_agg(jsonb_build_array(s.clave, s.categoria, s.cuartel)) FROM public.partes_asistencia s WHERE s.parte_id = p.id), '[]'::jsonb)
      ) ORDER BY p.fecha_inicio, p.id) FROM public.partes_emergencia p), '[]'::jsonb),
    'guardias', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', g.id, 'f', g.fecha, 't', g.tipo, 'x', g.creado_por = 'Importación Excel',
        'cp', g.creado_por,
        'i', COALESCE((SELECT jsonb_agg(jsonb_build_array(i.clave, COALESCE(i.de_turno,false), COALESCE(i.observacion,''), COALESCE(i.es_jefe,false), COALESCE(i.es_conductor,false))) FROM public.guardias_integrantes i WHERE i.guardia_id = g.id), '[]'::jsonb)
      ) ORDER BY g.fecha, g.tipo) FROM public.guardias g), '[]'::jsonb),
    'cargos', COALESCE((SELECT jsonb_agg(jsonb_build_array(a.cargo, a.usuario, a.desde, a.hasta) ORDER BY a.cargo, a.desde) FROM public.pd_cargo_asignaciones a), '[]'::jsonb),
    'personas', COALESCE((SELECT jsonb_agg(jsonb_build_array(u.usuario, u.nombre_persona, u.categoria, COALESCE(u.lista,false), _pd_permiso_de(u.usuario), COALESCE(u.conductor_rentado,false)) ORDER BY u.nombre_persona) FROM public.usuarios u), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $function$;

alter table public.pd_cargo_asignaciones drop column if exists rol_oficial;
-- La oficialidad actual queda desde ahora con «Oficial» por su cargo.
select public._pd_oficial_al_cargo(null);
