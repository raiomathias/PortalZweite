-- Próximo período de la oficialidad: se deja preparado y entra en vigencia solo, a las 00:00 de Chile.
-- Todo depende de las fechas de las asignaciones; no hay procesos programados. Requiere cargos_categorias.sql.
--
--   pd_cargo_asignaciones.rol_oficial   la asignación da el rol «Oficial» mientras está vigente (solo cargos operativos)
--   _pd_roles_de                        roles de una persona: los de Roles + «oficial» si tiene un cargo vigente que lo da
--   _pd_permisos_de / pd_admin_roles / pd_admin_roles_usuarios   usan los roles efectivos
--   pd_admin_periodo_guardar            guarda de una vez quién asume, quién se mantiene y qué queda vacante
--   _pd_clave_persona                   sin fecha: hoy en Chile (antes, UTC)

alter table public.pd_cargo_asignaciones add column if not exists rol_oficial boolean not null default false;

CREATE OR REPLACE FUNCTION public._pd_hoy_chile()
 RETURNS date
 LANGUAGE sql
 STABLE
AS $function$ select (now() at time zone 'America/Santiago')::date $function$;

CREATE OR REPLACE FUNCTION public._pd_clave_persona(p_clave text, p_fecha date)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select a.usuario from pd_cargo_asignaciones a
                    where a.cargo = p_clave and a.desde <= coalesce(p_fecha, _pd_hoy_chile())
                      and (a.hasta is null or a.hasta >= coalesce(p_fecha, _pd_hoy_chile()))
                    order by a.desde desc limit 1), p_clave)
$function$;

CREATE OR REPLACE FUNCTION public._pd_roles_de(p_usuario text)
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(array_agg(DISTINCT x.rol ORDER BY x.rol), '{}') FROM (
    SELECT unnest(COALESCE(u.roles, '{}')) AS rol FROM usuarios u WHERE u.usuario = p_usuario
    UNION
    SELECT 'oficial' FROM pd_cargo_asignaciones a JOIN pd_cargos c ON c.clave = a.cargo
     WHERE a.usuario = p_usuario AND a.rol_oficial AND c.categoria = 'operativo'
       AND a.desde <= _pd_hoy_chile() AND (a.hasta IS NULL OR a.hasta >= _pd_hoy_chile())
  ) x
$function$;
revoke execute on function public._pd_roles_de(text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public._pd_permisos_de(p_usuario text)
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH base AS (
    SELECT unnest(COALESCE(u.admin_menus, '{}')) p FROM usuarios u WHERE u.usuario = p_usuario
    UNION
    SELECT unnest(COALESCE(pr.admin_menus, '{}')) FROM usuarios u JOIN permisos_rol pr ON pr.rol = u.permisos WHERE u.usuario = p_usuario
    UNION
    SELECT unnest(r.permisos) FROM usuarios u JOIN pd_roles r ON r.rol = ANY (public._pd_roles_de(u.usuario)) WHERE u.usuario = p_usuario
  ), ext AS (
    SELECT p FROM base
    UNION SELECT 'emergencias' FROM base WHERE p = 'emergencias_editar'
    UNION SELECT 'preselecciones' FROM base WHERE p = 'preselecciones_todas'
  )
  SELECT COALESCE(array_agg(DISTINCT p ORDER BY p), '{}') FROM ext
$function$;

CREATE OR REPLACE FUNCTION public.pd_admin_roles_usuarios(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb;
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN RAISE EXCEPTION 'Solo el Administrador de sistema'; END IF;
  RETURN COALESCE((SELECT jsonb_object_agg(x.usuario, to_jsonb(x.roles)) FROM (SELECT u.usuario, public._pd_roles_de(u.usuario) AS roles FROM usuarios u) x WHERE cardinality(x.roles) > 0), '{}'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_roles(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb;
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN RAISE EXCEPTION 'Solo el Administrador de sistema'; END IF;
  RETURN jsonb_build_object(
    'permisos', to_jsonb(public._pd_permisos_validos()),
    'roles', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'rol', r.rol, 'nombre', r.nombre, 'permisos', to_jsonb(r.permisos),
        'personas', COALESCE((SELECT jsonb_agg(u.usuario ORDER BY u.nombre_persona) FROM usuarios u WHERE r.rol = ANY (COALESCE(u.roles, '{}'))), '[]'::jsonb),
        'por_cargo', COALESCE((SELECT jsonb_agg(u.usuario ORDER BY u.nombre_persona) FROM usuarios u WHERE r.rol = ANY (public._pd_roles_de(u.usuario)) AND NOT (r.rol = ANY (COALESCE(u.roles, '{}')))), '[]'::jsonb)
      ) ORDER BY r.nombre) FROM pd_roles r), '[]'::jsonb));
END $function$;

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
    'asignaciones', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'cargo', a.cargo, 'usuario', a.usuario, 'nombre', u.nombre_persona, 'desde', a.desde, 'hasta', a.hasta, 'rol_oficial', a.rol_oficial) ORDER BY a.cargo, a.desde DESC)
                              FROM pd_cargo_asignaciones a LEFT JOIN usuarios u ON u.usuario = a.usuario), '[]'::jsonb));
END $function$;

drop function if exists public.pd_admin_asignacion_guardar(uuid, bigint, text, text, date, date);
CREATE OR REPLACE FUNCTION public.pd_admin_asignacion_guardar(p_token uuid, p_id bigint, p_cargo text, p_usuario text, p_desde date, p_hasta date, p_rol_oficial boolean DEFAULT NULL)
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
    INSERT INTO pd_cargo_asignaciones(cargo, usuario, desde, hasta, creado_por, rol_oficial) VALUES (p_cargo, p_usuario, p_desde, p_hasta, v_s->>'usuario', coalesce(p_rol_oficial, false)) RETURNING id INTO v_id;
  ELSE
    SELECT to_jsonb(a) INTO v_antes FROM pd_cargo_asignaciones a WHERE id = p_id;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'La asignación ya no existe'; END IF;
    UPDATE pd_cargo_asignaciones SET cargo = p_cargo, usuario = p_usuario, desde = p_desde, hasta = p_hasta, rol_oficial = coalesce(p_rol_oficial, rol_oficial) WHERE id = p_id;
    v_id := p_id;
  END IF;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', CASE WHEN p_id IS NULL THEN 'asignar_cargo' ELSE 'editar_asignacion' END, p_cargo, v_s->>'usuario', v_s->>'nombre', v_antes,
          jsonb_build_object('cargo', p_cargo, 'usuario', p_usuario, 'desde', p_desde, 'hasta', p_hasta, 'rol_oficial', (SELECT a.rol_oficial FROM pd_cargo_asignaciones a WHERE a.id = v_id)));
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END $function$;

-- p_titulares: [{"cargo": "42", "usuario": "266"}, {"cargo": "204", "usuario": null}] (null = vacante).
-- Los cargos que no vienen en la lista no cambian. Guardar de nuevo reemplaza lo preparado antes para esos cargos.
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

  -- El rol «Oficial» dado a mano a quien hoy tiene un cargo operativo pasa a depender del cargo, para que termine con él.
  WITH m AS (
    UPDATE pd_cargo_asignaciones a SET rol_oficial = true FROM pd_cargos c, usuarios u
     WHERE c.clave = a.cargo AND c.categoria = 'operativo' AND a.cargo = ANY (v_cargos) AND u.usuario = a.usuario AND 'oficial' = ANY (u.roles)
       AND a.desde <= v_hoy AND (a.hasta IS NULL OR a.hasta >= v_hoy) RETURNING a.usuario
  )
  UPDATE usuarios SET roles = array_remove(roles, 'oficial') WHERE usuario IN (SELECT m.usuario FROM m);

  DELETE FROM pd_cargo_asignaciones WHERE cargo = ANY (v_cargos) AND desde > v_hoy;
  -- Los titulares de hoy siguen hasta el día antes del cambio.
  UPDATE pd_cargo_asignaciones SET hasta = p_desde - 1 WHERE cargo = ANY (v_cargos) AND desde <= v_hoy AND (hasta IS NULL OR hasta >= v_hoy);
  INSERT INTO pd_cargo_asignaciones(cargo, usuario, desde, hasta, creado_por, rol_oficial)
  SELECT c.clave, t->>'usuario', p_desde, p_hasta, v_s->>'usuario', c.categoria = 'operativo'
    FROM jsonb_array_elements(p_titulares) t JOIN pd_cargos c ON c.clave = t->>'cargo' WHERE t->>'usuario' IS NOT NULL;

  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.cargo, a.desde), '[]'::jsonb) INTO v_despues
    FROM pd_cargo_asignaciones a WHERE a.cargo = ANY (v_cargos) AND (a.hasta IS NULL OR a.hasta >= v_hoy);
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', 'preparar_periodo', to_char(p_desde, 'DD-MM-YYYY'), v_s->>'usuario', v_s->>'nombre',
          jsonb_build_object('asignaciones', v_antes), jsonb_build_object('asignaciones', v_despues));
  RETURN jsonb_build_object('ok', true);
END $function$;
