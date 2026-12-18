-- PortalZweite · Edición de una guardia desde el panel admin (Estadísticas › Guardias › Calendario).
-- A diferencia de pd_guardar_guardia (que identifica la guardia por fecha + tipo), esta la identifica por id,
-- así que permite moverla a otra fecha o tipo. Exige el menú «guardias» (el Administrador de sistema lo tiene).
-- p_datos: el mismo payload de pd_guardar_guardia (fecha, tipo, observaciones, versionBase, integrantes, parteIds).
CREATE OR REPLACE FUNCTION public.pd_admin_editar_guardia(p_token uuid, p_id bigint, p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  a jsonb;
  v_fecha date := nullif(p_datos->>'fecha', '')::date;
  v_tipo text := p_datos->>'tipo';
  v_base text := p_datos->>'versionBase';
  g guardias%rowtype;
  v_antes jsonb; x jsonb;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'guardias');
  a := _pd_actor(p_token);
  IF v_fecha IS NULL OR v_tipo IS NULL OR v_tipo NOT IN ('Diurna', 'Nocturna') THEN
    RAISE EXCEPTION 'Fecha o tipo de guardia inválidos';
  END IF;
  IF jsonb_array_length(coalesce(p_datos->'integrantes', '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'La guardia necesita al menos un integrante';
  END IF;

  SELECT * INTO g FROM guardias WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'CONFLICTO: la guardia ya no existe, vuelve a cargar los datos'; END IF;
  -- Mismo candado que pd_guardar_guardia, para la posición actual y para la de destino.
  PERFORM pg_advisory_xact_lock(hashtext('pd_guardia_' || g.fecha::text || g.tipo));
  IF (v_fecha, v_tipo) IS DISTINCT FROM (g.fecha, g.tipo) THEN
    PERFORM pg_advisory_xact_lock(hashtext('pd_guardia_' || v_fecha::text || v_tipo));
  END IF;
  SELECT * INTO g FROM guardias WHERE id = p_id FOR UPDATE;
  IF v_base IS NULL OR v_base <> g.version::text THEN
    RAISE EXCEPTION 'CONFLICTO: la guardia fue modificada por otra persona';
  END IF;
  IF EXISTS (SELECT 1 FROM guardias WHERE fecha = v_fecha AND tipo = v_tipo AND id <> p_id) THEN
    RAISE EXCEPTION 'Ya existe una guardia % el %. Ábrela y edítala ahí.', lower(v_tipo), to_char(v_fecha, 'DD-MM-YYYY');
  END IF;

  v_antes := _pd_guardia_json(g.id);
  UPDATE guardias
     SET fecha = v_fecha, tipo = v_tipo,
         uid = 'G-' || to_char(v_fecha, 'YYYYMMDD') || '-' || left(v_tipo, 1),
         observaciones = nullif(p_datos->>'observaciones', ''), version = version + 1,
         modificado_por = a->>'nombre', modificado_en = now()
   WHERE id = g.id RETURNING * INTO g;
  DELETE FROM guardias_integrantes WHERE guardia_id = g.id;
  DELETE FROM guardias_emergencias WHERE guardia_id = g.id;

  FOR x IN SELECT value FROM jsonb_array_elements(p_datos->'integrantes') LOOP
    INSERT INTO guardias_integrantes (guardia_id, clave, nombre, es_jefe, es_conductor, pieza, cama, observacion, de_turno)
    VALUES (g.id, x->>'clave', coalesce(_pd_persona_nombre(x->>'clave'), x->>'clave'),
            coalesce((x->>'esJefe')::boolean, false), coalesce((x->>'esConductor')::boolean, false),
            nullif(x->>'pieza', ''), nullif(x->>'cama', ''), nullif(x->>'observacion', ''),
            coalesce((x->>'deTurno')::boolean, true));
  END LOOP;

  INSERT INTO guardias_emergencias (guardia_id, parte_id)
  SELECT g.id, v::bigint FROM jsonb_array_elements_text(coalesce(p_datos->'parteIds', '[]'::jsonb)) v
  ON CONFLICT DO NOTHING;

  PERFORM _pd_audit('guardia', 'EDITAR', g.uid, a, v_antes, _pd_guardia_json(g.id));
  RETURN jsonb_build_object('id', g.id, 'uid', g.uid, 'version', g.version);
END $$;
REVOKE ALL ON FUNCTION public.pd_admin_editar_guardia(uuid, bigint, jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.pd_admin_editar_guardia(uuid, bigint, jsonb) TO anon, authenticated;
