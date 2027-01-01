-- PortalZweite · Datos para empezar una guardia sin marcar a todos uno por uno.
-- Devuelve la última guardia del mismo tipo (hasta 31 días atrás) y el turno cargado para esa fecha:
-- el del día si existe; si no, en las nocturnas, el de la semana (con su refuerzo de viernes o sábado).
-- Solo lectura. Cualquier voluntario con sesión puede registrar guardias, por eso no exige el menú «guardias».
CREATE OR REPLACE FUNCTION public.pd_sugerencia_guardia(p_token uuid, p_fecha date, p_tipo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_id bigint; d turnos_dia%rowtype; s turnos_semanales%rowtype; v_turno jsonb;
BEGIN
  PERFORM _pd_actor(p_token);
  IF p_fecha IS NULL OR p_tipo IS NULL OR p_tipo NOT IN ('Diurna', 'Nocturna') THEN RAISE EXCEPTION 'Fecha o tipo de guardia inválidos'; END IF;

  SELECT id INTO v_id FROM guardias WHERE tipo = p_tipo AND fecha < p_fecha AND fecha >= p_fecha - 31 ORDER BY fecha DESC LIMIT 1;

  SELECT * INTO d FROM turnos_dia WHERE fecha = p_fecha AND tipo = p_tipo;
  IF FOUND THEN
    v_turno := jsonb_build_object('titulo', d.titulo, 'conductor', d.conductor,
      'personas', to_jsonb(array_remove(array_prepend(d.a_cargo, d.integrantes), NULL)));
  ELSIF p_tipo = 'Nocturna' THEN
    SELECT * INTO s FROM turnos_semanales WHERE p_fecha BETWEEN desde AND hasta ORDER BY desde DESC LIMIT 1;
    IF FOUND THEN
      v_turno := jsonb_build_object('titulo', 'Turno de la semana', 'conductor', NULL,
        'personas', to_jsonb(array_remove(array_prepend(s.responsable, s.integrantes)
          || CASE extract(dow FROM p_fecha)::int WHEN 5 THEN s.refuerzo_viernes WHEN 6 THEN s.refuerzo_sabado END, NULL)));
    END IF;
  END IF;

  RETURN jsonb_build_object('anterior', CASE WHEN v_id IS NULL THEN NULL ELSE _pd_guardia_json(v_id) END, 'turno', v_turno);
END $$;
REVOKE ALL ON FUNCTION public.pd_sugerencia_guardia(uuid, date, text) FROM public;
GRANT EXECUTE ON FUNCTION public.pd_sugerencia_guardia(uuid, date, text) TO anon, authenticated;
