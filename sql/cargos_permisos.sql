-- Permisos que da cada cargo operativo: «Oficial» (Capitán, Tenientes) o «Ayudante» (Ayudantes). Los administrativos no dan ninguno.
-- Se reciben al empezar el cargo y se pierden al terminar, sin asignarlos a mano. Requiere cargos_hora.sql.
-- p_rol es opcional para que la versión anterior del portal siga guardando mientras se publica la nueva.

alter table public.pd_cargos add column if not exists rol text;
update public.pd_cargos set rol = 'oficial' where categoria = 'operativo' and rol is null;
alter table public.pd_cargos drop constraint if exists pd_cargos_rol_check;
alter table public.pd_cargos add constraint pd_cargos_rol_check
  check ((categoria = 'operativo' and rol is not null and rol in ('oficial', 'ayudante')) or (categoria = 'administrativo' and rol is null));

-- ¿Tiene ahora un cargo que da ese rol?
CREATE OR REPLACE FUNCTION public._pd_rol_por_cargo(p_usuario text, p_rol text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM pd_cargo_asignaciones a JOIN pd_cargos c ON c.clave = a.cargo
    WHERE a.usuario = p_usuario AND c.rol = p_rol
      AND _pd_cargo_rango(a.desde, a.desde_hora, a.hasta, a.hasta_hora) @> _pd_ahora_chile())
$function$;
revoke execute on function public._pd_rol_por_cargo(text, text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public._pd_es_oficial(p_usuario text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT _pd_rol_por_cargo(p_usuario, 'oficial') $function$;

CREATE OR REPLACE FUNCTION public._pd_roles_de(p_usuario text)
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(array_agg(DISTINCT x.rol ORDER BY x.rol), '{}') FROM (
    SELECT unnest(COALESCE(u.roles, '{}')) AS rol FROM usuarios u WHERE u.usuario = p_usuario
    UNION
    SELECT r FROM unnest(ARRAY['oficial', 'ayudante']) r WHERE _pd_rol_por_cargo(p_usuario, r)
  ) x
$function$;

-- El cargo reemplaza lo asignado a mano: así, al dejarlo, no quedan permisos colgados.
CREATE OR REPLACE FUNCTION public._pd_oficial_al_cargo(p_sesion jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  WITH antes AS (
    SELECT u.usuario, u.nombre_persona, u.permisos, u.roles FROM usuarios u
     WHERE (_pd_es_oficial(u.usuario) AND (u.permisos = 'Oficial' OR 'oficial' = ANY (coalesce(u.roles, '{}'))))
        OR ('ayudante' = ANY (coalesce(u.roles, '{}')) AND _pd_rol_por_cargo(u.usuario, 'ayudante')) FOR UPDATE
  ), upd AS (
    UPDATE usuarios u SET permisos = CASE WHEN u.permisos = 'Oficial' AND _pd_es_oficial(u.usuario) THEN 'Voluntario' ELSE u.permisos END,
           roles = ARRAY(SELECT x.r FROM unnest(coalesce(u.roles, '{}')) WITH ORDINALITY x(r, n) WHERE NOT (x.r IN ('oficial', 'ayudante') AND _pd_rol_por_cargo(u.usuario, x.r)) ORDER BY x.n)
      FROM antes a WHERE a.usuario = u.usuario RETURNING u.usuario, u.permisos, u.roles
  )
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  SELECT now(), 'cargo', 'permisos_por_cargo', a.usuario, p_sesion->>'usuario', coalesce(p_sesion->>'nombre', 'Sistema'),
         jsonb_build_object('persona', a.nombre_persona, 'permisos', a.permisos, 'roles', to_jsonb(a.roles)),
         jsonb_build_object('persona', a.nombre_persona, 'permisos', d.permisos, 'roles', to_jsonb(d.roles))
    FROM upd d JOIN antes a ON a.usuario = d.usuario;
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
    'cargos', COALESCE((SELECT jsonb_agg(jsonb_build_object('clave', c.clave, 'nombre', c.nombre, 'orden', c.orden, 'categoria', c.categoria, 'rol', c.rol) ORDER BY c.orden, c.clave) FROM pd_cargos c), '[]'::jsonb),
    'asignaciones', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'cargo', a.cargo, 'usuario', a.usuario, 'nombre', u.nombre_persona, 'desde', a.desde, 'hasta', a.hasta,
                              'desde_hora', to_char(a.desde_hora, 'HH24:MI'), 'hasta_hora', to_char(a.hasta_hora, 'HH24:MI')) ORDER BY a.cargo, a.desde DESC, a.desde_hora DESC)
                              FROM pd_cargo_asignaciones a LEFT JOIN usuarios u ON u.usuario = a.usuario), '[]'::jsonb));
END $function$;

drop function if exists public.pd_admin_cargo_guardar(uuid, text, text, text, integer, text);
CREATE OR REPLACE FUNCTION public.pd_admin_cargo_guardar(p_token uuid, p_clave_original text, p_clave text, p_nombre text, p_orden integer, p_categoria text DEFAULT NULL::text, p_rol text DEFAULT NULL::text)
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
  IF p_rol IS NOT NULL AND p_rol NOT IN ('oficial', 'ayudante') THEN RAISE EXCEPTION 'Permisos no válidos para el cargo'; END IF;
  IF EXISTS (SELECT 1 FROM usuarios WHERE usuario = v_clave) THEN
    RAISE EXCEPTION 'La clave % ya es la clave de voluntario de %', v_clave, (SELECT nombre_persona FROM usuarios WHERE usuario = v_clave);
  END IF;
  IF nullif(btrim(coalesce(p_clave_original, '')), '') IS NULL THEN
    IF EXISTS (SELECT 1 FROM pd_cargos WHERE clave = v_clave) THEN RAISE EXCEPTION 'Ya existe un cargo con la clave %', v_clave; END IF;
    INSERT INTO pd_cargos(clave, nombre, orden, categoria, rol) VALUES (v_clave, v_nombre, coalesce(p_orden, 0), coalesce(p_categoria, 'operativo'),
      CASE WHEN coalesce(p_categoria, 'operativo') = 'operativo' THEN coalesce(p_rol, 'oficial') END);
  ELSE
    SELECT to_jsonb(c) INTO v_antes FROM pd_cargos c WHERE clave = p_clave_original;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'No existe el cargo %', p_clave_original; END IF;
    IF v_clave <> p_clave_original AND EXISTS (SELECT 1 FROM pd_cargos WHERE clave = v_clave) THEN RAISE EXCEPTION 'Ya existe un cargo con la clave %', v_clave; END IF;
    UPDATE pd_cargos SET clave = v_clave, nombre = v_nombre, orden = coalesce(p_orden, orden), categoria = coalesce(p_categoria, categoria),
      rol = CASE WHEN coalesce(p_categoria, categoria) = 'operativo' THEN coalesce(p_rol, rol, 'oficial') END WHERE clave = p_clave_original;
  END IF;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', CASE WHEN v_antes IS NULL THEN 'crear_cargo' ELSE 'editar_cargo' END, v_clave, v_s->>'usuario', v_s->>'nombre', v_antes,
          (SELECT jsonb_build_object('clave', c.clave, 'nombre', c.nombre, 'orden', c.orden, 'categoria', c.categoria, 'rol', c.rol) FROM pd_cargos c WHERE c.clave = v_clave));
  PERFORM _pd_oficial_al_cargo(v_s);
  RETURN jsonb_build_object('ok', true, 'clave', v_clave);
END $function$;
