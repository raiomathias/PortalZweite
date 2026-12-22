-- Categoría de los cargos con clave radial: operativo (Capitán, Tenientes…) o administrativo (Director…).
-- Solo ordena el panel «Claves radiales»; no cambia los partes ni las estadísticas. Requiere cargos_radiales.sql.
-- p_categoria es opcional para que la versión anterior del portal siga guardando mientras se publica la nueva.

alter table public.pd_cargos add column if not exists categoria text not null default 'operativo' check (categoria in ('operativo', 'administrativo'));
update public.pd_cargos set categoria = 'administrativo' where clave = '72' and nombre = 'Director';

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

drop function if exists public.pd_admin_cargo_guardar(uuid, text, text, text, integer);
CREATE OR REPLACE FUNCTION public.pd_admin_cargo_guardar(p_token uuid, p_clave_original text, p_clave text, p_nombre text, p_orden integer, p_categoria text DEFAULT NULL)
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
  RETURN jsonb_build_object('ok', true, 'clave', v_clave);
END $function$;
