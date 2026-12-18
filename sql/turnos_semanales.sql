-- PortalZweite · Turnos semanales de guardia nocturna (Orden del Día de turnos).
-- Cada fila es una semana (normalmente de domingo a sábado) con su oficial (201–204, opcional), responsable,
-- integrantes y refuerzos de fin de semana. Los nombres se guardan tal como aparecen en la Orden del Día.
-- Sin acceso directo a la tabla (RLS sin políticas): solo por las funciones pd_admin_* con el menú «guardias».
CREATE TABLE IF NOT EXISTS public.turnos_semanales (
  id bigserial PRIMARY KEY,
  desde date NOT NULL,
  hasta date NOT NULL,
  oficial text,
  responsable text NOT NULL,
  integrantes text[] NOT NULL DEFAULT '{}',
  refuerzo_viernes text,
  refuerzo_sabado text,
  orden text,
  creado_por text, creado_en timestamptz NOT NULL DEFAULT now(),
  modificado_por text, modificado_en timestamptz,
  CONSTRAINT turnos_semanales_rango CHECK (hasta >= desde AND hasta - desde <= 31)
);
ALTER TABLE public.turnos_semanales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.turnos_semanales FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public._pd_turno_json(t public.turnos_semanales)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('id', t.id, 'desde', t.desde, 'hasta', t.hasta, 'oficial', t.oficial, 'responsable', t.responsable,
    'integrantes', to_jsonb(t.integrantes), 'refuerzo_viernes', t.refuerzo_viernes, 'refuerzo_sabado', t.refuerzo_sabado, 'orden', t.orden)
$$;

-- Turnos que se cruzan con el rango (o todos si ambos son nulos), ordenados por fecha.
CREATE OR REPLACE FUNCTION public.pd_admin_turnos(p_token uuid, p_desde date, p_hasta date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'guardias');
  RETURN coalesce((
    SELECT jsonb_agg(_pd_turno_json(t) ORDER BY t.desde, t.id) FROM turnos_semanales t
    WHERE (p_hasta IS NULL OR t.desde <= p_hasta) AND (p_desde IS NULL OR t.hasta >= p_desde)
  ), '[]'::jsonb);
END $$;

-- Crea (sin id) o actualiza (con id) un turno. Rechaza que se cruce con otro turno.
CREATE OR REPLACE FUNCTION public.pd_admin_guardar_turno(p_token uuid, p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  a jsonb;
  v_id bigint := nullif(p_datos->>'id', '')::bigint;
  v_desde date := nullif(p_datos->>'desde', '')::date;
  v_hasta date := nullif(p_datos->>'hasta', '')::date;
  v_resp text := nullif(btrim(p_datos->>'responsable'), '');
  v_ints text[] := coalesce((SELECT array_agg(btrim(x)) FROM jsonb_array_elements_text(coalesce(p_datos->'integrantes', '[]'::jsonb)) x WHERE btrim(x) <> ''), '{}');
  v_antes jsonb; t turnos_semanales%rowtype;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'guardias');
  a := _pd_actor(p_token);
  IF v_desde IS NULL OR v_hasta IS NULL OR v_hasta < v_desde THEN RAISE EXCEPTION 'Revisa las fechas del turno'; END IF;
  IF v_hasta - v_desde > 31 THEN RAISE EXCEPTION 'Un turno no puede durar más de un mes'; END IF;
  IF v_resp IS NULL THEN RAISE EXCEPTION 'Falta el responsable del turno'; END IF;
  IF EXISTS (SELECT 1 FROM turnos_semanales WHERE id IS DISTINCT FROM v_id AND desde <= v_hasta AND hasta >= v_desde) THEN
    RAISE EXCEPTION 'Esas fechas se cruzan con otro turno ya cargado';
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO turnos_semanales (desde, hasta, oficial, responsable, integrantes, refuerzo_viernes, refuerzo_sabado, orden, creado_por)
    VALUES (v_desde, v_hasta, nullif(btrim(p_datos->>'oficial'), ''), v_resp, v_ints, nullif(btrim(p_datos->>'refuerzo_viernes'), ''),
            nullif(btrim(p_datos->>'refuerzo_sabado'), ''), nullif(btrim(p_datos->>'orden'), ''), a->>'nombre')
    RETURNING * INTO t;
  ELSE
    SELECT _pd_turno_json(x) INTO v_antes FROM turnos_semanales x WHERE x.id = v_id;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'El turno ya no existe, vuelve a cargar los datos'; END IF;
    UPDATE turnos_semanales SET desde = v_desde, hasta = v_hasta, oficial = nullif(btrim(p_datos->>'oficial'), ''), responsable = v_resp,
           integrantes = v_ints, refuerzo_viernes = nullif(btrim(p_datos->>'refuerzo_viernes'), ''), refuerzo_sabado = nullif(btrim(p_datos->>'refuerzo_sabado'), ''),
           orden = nullif(btrim(p_datos->>'orden'), ''), modificado_por = a->>'nombre', modificado_en = now()
     WHERE id = v_id RETURNING * INTO t;
  END IF;
  PERFORM _pd_audit('turno', CASE WHEN v_antes IS NULL THEN 'CREAR' ELSE 'EDITAR' END,
                    to_char(t.desde, 'DD-MM-YYYY') || ' al ' || to_char(t.hasta, 'DD-MM-YYYY'), a, v_antes, _pd_turno_json(t));
  RETURN _pd_turno_json(t);
END $$;

CREATE OR REPLACE FUNCTION public.pd_admin_eliminar_turno(p_token uuid, p_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb; t turnos_semanales%rowtype;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'guardias');
  a := _pd_actor(p_token);
  DELETE FROM turnos_semanales WHERE id = p_id RETURNING * INTO t;
  IF NOT FOUND THEN RAISE EXCEPTION 'El turno ya no existe, vuelve a cargar los datos'; END IF;
  PERFORM _pd_audit('turno', 'ELIMINAR', to_char(t.desde, 'DD-MM-YYYY') || ' al ' || to_char(t.hasta, 'DD-MM-YYYY'), a, _pd_turno_json(t), NULL);
  RETURN jsonb_build_object('ok', true);
END $$;

REVOKE ALL ON FUNCTION public.pd_admin_turnos(uuid, date, date) FROM public;
REVOKE ALL ON FUNCTION public.pd_admin_guardar_turno(uuid, jsonb) FROM public;
REVOKE ALL ON FUNCTION public.pd_admin_eliminar_turno(uuid, bigint) FROM public;
GRANT EXECUTE ON FUNCTION public.pd_admin_turnos(uuid, date, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pd_admin_guardar_turno(uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pd_admin_eliminar_turno(uuid, bigint) TO anon, authenticated;
