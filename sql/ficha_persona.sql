-- PortalZweite · Ficha individual de personal (Panel admin → Personal → Ver ficha).
-- Cambio aditivo en pd_admin_stats_datos: agrega quién registró cada parte y cada guardia.
--   partes[].r  = partes_emergencia.reportado_por (clave de quien reportó el parte)
--   guardias[].cp = guardias.creado_por (nombre de quien creó la guardia; texto libre)
-- El resto de la salida no cambia (incluye el cuartel en la asistencia, como la versión en producción).
-- Acceso: Administrador de sistema o menú «estadisticas» (igual que antes).
CREATE OR REPLACE FUNCTION public.pd_admin_stats_datos(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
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
        'a', COALESCE((SELECT jsonb_agg(jsonb_build_array(s.clave, s.categoria, s.cuartel)) FROM public.partes_asistencia s WHERE s.parte_id = p.id), '[]'::jsonb)
      ) ORDER BY p.fecha_inicio, p.id) FROM public.partes_emergencia p), '[]'::jsonb),
    'guardias', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', g.id, 'f', g.fecha, 't', g.tipo, 'x', g.creado_por = 'Importación Excel',
        'cp', g.creado_por,
        'i', COALESCE((SELECT jsonb_agg(jsonb_build_array(i.clave, COALESCE(i.de_turno,false), COALESCE(i.observacion,''), COALESCE(i.es_jefe,false), COALESCE(i.es_conductor,false))) FROM public.guardias_integrantes i WHERE i.guardia_id = g.id), '[]'::jsonb)
      ) ORDER BY g.fecha, g.tipo) FROM public.guardias g), '[]'::jsonb),
    'personas', COALESCE((SELECT jsonb_agg(jsonb_build_array(u.usuario, u.nombre_persona, u.categoria, COALESCE(u.lista,false), u.permisos) ORDER BY u.nombre_persona) FROM public.usuarios u), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $function$;
