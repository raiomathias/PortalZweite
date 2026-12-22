-- Conductor rentado: persona contratada (no voluntaria) que conduce las máquinas.
-- No tiene lista (no aparece en asistencia, guardias como integrante ni rankings), pero sí se puede elegir como
-- conductor en partes y guardias. Las estadísticas de conductores permiten mostrarlo u ocultarlo.
--
-- Cambios:
--   usuarios.conductor_rentado (boolean, default false); se marca a Kurt Heilig (62)
--   pd_set_conductor_rentado   nueva: marca o desmarca (mismo permiso que editar personas), con auditoría
--   listar_usuarios            devuelve conductor_rentado
--   pd_directorio              incluye a los rentados en 'conductores' y en la nueva lista 'rentados'
--                              (las categorías, 'jefes' y 'todos' siguen siendo solo personas con lista)
--   pd_admin_stats_datos       'u' por parte: [[unidad, conductor]]; 'personas' agrega conductor_rentado (6º valor)

alter table public.usuarios add column if not exists conductor_rentado boolean not null default false;
update public.usuarios set conductor_rentado = true where usuario = '62' and nombre_persona = 'Kurt Heilig';

CREATE OR REPLACE FUNCTION public.pd_set_conductor_rentado(p_token uuid, p_usuario text, p_rentado boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_sesion jsonb; v_antes boolean; v_nombre text; v_permisos text;
BEGIN
  v_sesion := _validar_sesion(p_token);
  SELECT conductor_rentado, nombre_persona, permisos INTO v_antes, v_nombre, v_permisos FROM public.usuarios WHERE usuario = p_usuario FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado: %', p_usuario; END IF;
  PERFORM _pd_exigir_gestion_usuario(v_sesion, p_usuario, v_permisos);
  UPDATE public.usuarios SET conductor_rentado = coalesce(p_rentado, false) WHERE usuario = p_usuario;
  IF v_antes IS DISTINCT FROM coalesce(p_rentado, false) THEN
    INSERT INTO public.auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
    VALUES (now(), 'usuario', 'conductor_rentado', p_usuario, v_sesion->>'clave', v_sesion->>'nombre',
            jsonb_build_object('conductor_rentado', v_antes), jsonb_build_object('conductor_rentado', coalesce(p_rentado, false), 'persona', v_nombre));
  END IF;
  RETURN jsonb_build_object('ok', true, 'usuario', p_usuario, 'conductor_rentado', coalesce(p_rentado, false));
END $function$;

CREATE OR REPLACE FUNCTION public.listar_usuarios(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sesion jsonb;
  v_puede_ver_pass boolean;
  v_result jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token);

  IF NOT _tiene_permiso(v_sesion->>'permisos', 'acceso_panel_usuarios') THEN
    RAISE EXCEPTION 'No tienes acceso al panel de usuarios';
  END IF;

  v_puede_ver_pass := _tiene_permiso(v_sesion->>'permisos', 'puede_ver_contrasenas');

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'usuario', usuario,
        'nombre', nombre_persona,
        'nombre_persona', nombre_persona,
        'permisos', permisos,
        'contrasena', CASE WHEN v_puede_ver_pass THEN contrasena ELSE NULL END,
        'es_encargado', es_encargado,
        'es_conductor', es_conductor,
        'conductor_rentado', conductor_rentado,
        'lista', lista,
        'categoria', categoria,
        'foto_url', foto_url
      )
      ORDER BY nombre_persona, usuario
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.usuarios;

  RETURN v_result;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.pd_directorio(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM _pd_actor(p_token);
  RETURN (
    WITH z AS (
      SELECT u.usuario, u.nombre_persona AS nombre, lower(coalesce(u.categoria, '')) AS cat,
             EXISTS (SELECT 1 FROM conductores_habilitados h WHERE h.usuario = u.usuario) OR coalesce(u.conductor_rentado, false) AS cond,
             coalesce(u.lista, false) AS en_lista, coalesce(u.conductor_rentado, false) AS rentado,
             coalesce(u.es_encargado, false) AS jefe,
             jsonb_build_object('clave', u.usuario, 'nombre', u.nombre_persona, 'nombreConClave', u.nombre_persona || ' (' || u.usuario || ')') AS j
        FROM usuarios u WHERE coalesce(u.lista, false) OR coalesce(u.conductor_rentado, false)
    )
    SELECT jsonb_build_object(
      'honorarios',   coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE en_lista AND cat = 'honorarios'), '[]'::jsonb),
      'activos',      coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE en_lista AND cat = 'activos'), '[]'::jsonb),
      'confederados', coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE en_lista AND cat = 'confederados'), '[]'::jsonb),
      'aspirantes',   coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE en_lista AND cat = 'aspirantes'), '[]'::jsonb),
      'conductores',  coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE cond), '[]'::jsonb),
      'jefes',        coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE en_lista AND jefe), '[]'::jsonb),
      'todos',        coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE en_lista), '[]'::jsonb),
      'rentados',     coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE rentado), '[]'::jsonb),
      'habilitaciones', coalesce((SELECT jsonb_object_agg(usuario, maquinas) FROM (
          SELECT h.usuario, jsonb_agg(h.maquina ORDER BY h.maquina) maquinas FROM conductores_habilitados h GROUP BY h.usuario) x), '{}'::jsonb)
    ) FROM z
  );
END $function$
;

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
    'personas', COALESCE((SELECT jsonb_agg(jsonb_build_array(u.usuario, u.nombre_persona, u.categoria, COALESCE(u.lista,false), u.permisos, COALESCE(u.conductor_rentado,false)) ORDER BY u.nombre_persona) FROM public.usuarios u), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $function$
;
