-- PortalZweite · Buscar sin distinguir acentos (agustin = Agustín, munoz = Muñoz) en Panel admin › Emergencias y Auditoría.
-- Solo cambia la comparación del texto buscado; no modifica datos ni permisos.

CREATE OR REPLACE FUNCTION public.pd_admin_auditoria(p_token uuid, p_entidad text, p_texto text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'auditoria');
  RETURN coalesce((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.fecha DESC) FROM (
      SELECT nombre, clave, accion, referencia, fecha, entidad, antes, despues
      FROM auditoria_pd
      WHERE (p_entidad IS NULL OR p_entidad = '' OR entidad = p_entidad)
        AND (p_texto IS NULL OR p_texto = ''
             OR unaccent(nombre) ILIKE '%' || unaccent(p_texto) || '%' OR unaccent(clave) ILIKE '%' || unaccent(p_texto) || '%'
             OR unaccent(referencia) ILIKE '%' || unaccent(p_texto) || '%')
      ORDER BY fecha DESC
      LIMIT 300) t), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_emergencias(p_token uuid, p_texto text, p_desde date, p_hasta date, p_pruebas text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_admin boolean;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'emergencias');
  v_admin := (public._pd_actor(p_token)->>'admin')::boolean;
  RETURN coalesce((
    SELECT jsonb_agg(
      (CASE WHEN v_admin THEN to_jsonb(p) ELSE to_jsonb(p) - 'propietario_rut' - 'encargado_rut' - 'contacto' END) || jsonb_build_object(
        'unidades', coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY u.id) FROM partes_unidades u WHERE u.parte_id = p.id), '[]'::jsonb),
        'asistentes', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.categoria, s.nombre) FROM partes_asistencia s WHERE s.parte_id = p.id), '[]'::jsonb))
      ORDER BY p.fecha_inicio DESC, p.id DESC)
    FROM (
      SELECT * FROM partes_emergencia pe
      WHERE (p_desde IS NULL OR pe.fecha_inicio >= p_desde)
        AND (p_hasta IS NULL OR pe.fecha_inicio <= p_hasta)
        AND (coalesce(p_pruebas, 'reales') = 'todas'
             OR (p_pruebas = 'pruebas' AND pe.es_prueba)
             OR (coalesce(p_pruebas, 'reales') = 'reales' AND NOT pe.es_prueba))
        AND (p_texto IS NULL OR p_texto = ''
             OR unaccent(pe.codigo) ILIKE '%' || unaccent(p_texto) || '%' OR unaccent(pe.direccion) ILIKE '%' || unaccent(p_texto) || '%'
             OR unaccent(pe.tipo_acto) ILIKE '%' || unaccent(p_texto) || '%' OR unaccent(pe.reportado_por_nombre) ILIKE '%' || unaccent(p_texto) || '%'
             OR unaccent(pe.reportado_por) ILIKE '%' || unaccent(p_texto) || '%'
             OR EXISTS (SELECT 1 FROM partes_asistencia s
                        WHERE s.parte_id = pe.id
                          AND (unaccent(s.nombre) ILIKE '%' || unaccent(p_texto) || '%' OR unaccent(s.clave) ILIKE '%' || unaccent(p_texto) || '%')))
      ORDER BY pe.fecha_inicio DESC, pe.id DESC
      LIMIT 500) p
  ), '[]'::jsonb);
END $function$;
