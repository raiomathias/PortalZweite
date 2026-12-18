-- PortalZweite · Turnos por día de la Orden del Día (diurnos de fin de semana, turnos especiales de fin de año, etc.).
-- Cada fila es un turno de una fecha y tipo (Diurna/Nocturna): título, horario/nota, conductor, oficial a cargo
-- (opcionales) e integrantes. Nombres tal cual aparecen en la Orden del Día. Un solo turno por fecha y tipo.
-- Sin acceso directo a la tabla (RLS sin políticas): solo por las funciones pd_admin_* con el menú «guardias».
CREATE TABLE IF NOT EXISTS public.turnos_dia (
  id bigserial PRIMARY KEY,
  fecha date NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('Diurna', 'Nocturna')),
  titulo text NOT NULL,
  nota text,
  conductor text,
  a_cargo text,
  integrantes text[] NOT NULL DEFAULT '{}',
  orden text,
  creado_por text, creado_en timestamptz NOT NULL DEFAULT now(),
  modificado_por text, modificado_en timestamptz,
  CONSTRAINT turnos_dia_unico UNIQUE (fecha, tipo)
);
ALTER TABLE public.turnos_dia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.turnos_dia FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public._pd_turno_dia_json(t public.turnos_dia)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('id', t.id, 'fecha', t.fecha, 'tipo', t.tipo, 'titulo', t.titulo, 'nota', t.nota, 'conductor', t.conductor,
    'a_cargo', t.a_cargo, 'integrantes', to_jsonb(t.integrantes), 'orden', t.orden)
$$;

-- Turnos por día dentro del rango (o todos si ambos son nulos), ordenados por fecha y tipo.
CREATE OR REPLACE FUNCTION public.pd_admin_turnos_dia(p_token uuid, p_desde date, p_hasta date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'guardias');
  RETURN coalesce((
    SELECT jsonb_agg(_pd_turno_dia_json(t) ORDER BY t.fecha, t.tipo, t.id) FROM turnos_dia t
    WHERE (p_desde IS NULL OR t.fecha >= p_desde) AND (p_hasta IS NULL OR t.fecha <= p_hasta)
  ), '[]'::jsonb);
END $$;

-- Crea (sin id) o actualiza (con id) un turno por día. Rechaza otro turno en la misma fecha y tipo.
CREATE OR REPLACE FUNCTION public.pd_admin_guardar_turno_dia(p_token uuid, p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  a jsonb;
  v_id bigint := nullif(p_datos->>'id', '')::bigint;
  v_fecha date := nullif(p_datos->>'fecha', '')::date;
  v_tipo text := p_datos->>'tipo';
  v_titulo text := nullif(btrim(p_datos->>'titulo'), '');
  v_ints text[] := coalesce((SELECT array_agg(btrim(x)) FROM jsonb_array_elements_text(coalesce(p_datos->'integrantes', '[]'::jsonb)) x WHERE btrim(x) <> ''), '{}');
  v_antes jsonb; t turnos_dia%rowtype;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'guardias');
  a := _pd_actor(p_token);
  IF v_fecha IS NULL THEN RAISE EXCEPTION 'Falta la fecha del turno'; END IF;
  IF v_tipo IS NULL OR v_tipo NOT IN ('Diurna', 'Nocturna') THEN RAISE EXCEPTION 'Indica si el turno es diurno o nocturno'; END IF;
  IF v_titulo IS NULL THEN RAISE EXCEPTION 'Falta el nombre del turno'; END IF;
  IF EXISTS (SELECT 1 FROM turnos_dia WHERE id IS DISTINCT FROM v_id AND fecha = v_fecha AND tipo = v_tipo) THEN
    RAISE EXCEPTION 'Ya hay un turno % cargado ese día', lower(v_tipo);
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO turnos_dia (fecha, tipo, titulo, nota, conductor, a_cargo, integrantes, orden, creado_por)
    VALUES (v_fecha, v_tipo, v_titulo, nullif(btrim(p_datos->>'nota'), ''), nullif(btrim(p_datos->>'conductor'), ''), nullif(btrim(p_datos->>'a_cargo'), ''),
            v_ints, nullif(btrim(p_datos->>'orden'), ''), a->>'nombre')
    RETURNING * INTO t;
  ELSE
    SELECT _pd_turno_dia_json(x) INTO v_antes FROM turnos_dia x WHERE x.id = v_id;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'El turno ya no existe, vuelve a cargar los datos'; END IF;
    UPDATE turnos_dia SET fecha = v_fecha, tipo = v_tipo, titulo = v_titulo, nota = nullif(btrim(p_datos->>'nota'), ''),
           conductor = nullif(btrim(p_datos->>'conductor'), ''), a_cargo = nullif(btrim(p_datos->>'a_cargo'), ''), integrantes = v_ints,
           orden = nullif(btrim(p_datos->>'orden'), ''), modificado_por = a->>'nombre', modificado_en = now()
     WHERE id = v_id RETURNING * INTO t;
  END IF;
  PERFORM _pd_audit('turno_dia', CASE WHEN v_antes IS NULL THEN 'CREAR' ELSE 'EDITAR' END,
                    t.tipo || ' ' || to_char(t.fecha, 'DD-MM-YYYY'), a, v_antes, _pd_turno_dia_json(t));
  RETURN _pd_turno_dia_json(t);
END $$;

CREATE OR REPLACE FUNCTION public.pd_admin_eliminar_turno_dia(p_token uuid, p_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb; t turnos_dia%rowtype;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'guardias');
  a := _pd_actor(p_token);
  DELETE FROM turnos_dia WHERE id = p_id RETURNING * INTO t;
  IF NOT FOUND THEN RAISE EXCEPTION 'El turno ya no existe, vuelve a cargar los datos'; END IF;
  PERFORM _pd_audit('turno_dia', 'ELIMINAR', t.tipo || ' ' || to_char(t.fecha, 'DD-MM-YYYY'), a, _pd_turno_dia_json(t), NULL);
  RETURN jsonb_build_object('ok', true);
END $$;

REVOKE ALL ON FUNCTION public.pd_admin_turnos_dia(uuid, date, date) FROM public;
REVOKE ALL ON FUNCTION public.pd_admin_guardar_turno_dia(uuid, jsonb) FROM public;
REVOKE ALL ON FUNCTION public.pd_admin_eliminar_turno_dia(uuid, bigint) FROM public;
GRANT EXECUTE ON FUNCTION public.pd_admin_turnos_dia(uuid, date, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pd_admin_guardar_turno_dia(uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pd_admin_eliminar_turno_dia(uuid, bigint) TO anon, authenticated;
