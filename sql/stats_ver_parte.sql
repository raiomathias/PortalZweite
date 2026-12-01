-- PortalZweite · Ficha de parte en SOLO LECTURA para el menú Estadísticas.
-- Ya aplicada en Supabase como migración «pd_stats_ver_parte»; se guarda aquí como respaldo.
-- Permite a quien tiene el menú 'estadisticas' (o al Administrador de sistema) consultar la ficha
-- completa de un parte (incluye RUT y contacto) con unidades y asistencia. No modifica nada:
-- la edición sigue siendo exclusiva de pd_admin_guardar_parte (solo Administrador de sistema).
CREATE OR REPLACE FUNCTION public.pd_stats_ver_parte(p_token uuid, p_id bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_parte jsonb;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'estadisticas');
  SELECT to_jsonb(p) INTO v_parte FROM public.partes_emergencia p WHERE p.id = p_id;
  IF v_parte IS NULL THEN RAISE EXCEPTION 'No existe el parte solicitado'; END IF;
  RETURN jsonb_build_object(
    'parte', v_parte,
    'unidades', COALESCE((SELECT jsonb_agg(to_jsonb(u) ORDER BY u.id) FROM public.partes_unidades u WHERE u.parte_id = p_id), '[]'::jsonb),
    'asistencia', COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.categoria, a.nombre) FROM public.partes_asistencia a WHERE a.parte_id = p_id), '[]'::jsonb)
  );
END $$;
REVOKE ALL ON FUNCTION public.pd_stats_ver_parte(uuid, bigint) FROM public;
GRANT EXECUTE ON FUNCTION public.pd_stats_ver_parte(uuid, bigint) TO anon, authenticated;
