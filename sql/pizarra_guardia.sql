-- PortalZweite · Pizarra de la guardia nocturna (reemplaza a la pizarra física de la entrada).
-- · Cada persona se anota en una cama (1 a 11) y solo ella puede eliminarse: desde su cuenta, sin volver a identificarse,
--   o en el televisor de la entrada, con su usuario y contraseña.
-- · El televisor no usa la cuenta de nadie: se abre con un PIN compartido. El PIN no va en este archivo, se guarda en la base.
-- · Oficial, responsable, grupo y quién está «de turno» salen de la Orden del Día (turnos_semanales y turnos_dia).
-- · Solo el oficial de turno o el responsable asignan carros y tipos de llamado, y escriben el aviso.
-- · Al salir, la fila no se borra: queda con «hasta», para prellenar el libro de guardia a la mañana siguiente.
-- Todo UPDATE lleva WHERE: la API pública rechaza los que no («UPDATE requires a WHERE clause»).
-- No modifica tablas existentes. Requiere: cargos_hora.sql, turnos_semanales.sql, turnos_dia.sql.

CREATE TABLE IF NOT EXISTS public.pizarra_camas (
  id bigserial PRIMARY KEY,
  cama int NOT NULL CHECK (cama BETWEEN 1 AND 11),
  usuario text NOT NULL,
  tipo text CHECK (tipo IN ('apoyo', 'reemplazo')), -- null: estaba en la Orden del Día al anotarse
  reemplaza text,
  carros text[] NOT NULL DEFAULT '{}',
  llamados text[] NOT NULL DEFAULT '{}',
  asignado_por text,
  anotado_en timestamptz NOT NULL DEFAULT now(), -- se conserva al cambiarse de cama
  desde timestamptz NOT NULL DEFAULT now(),
  hasta timestamptz,
  CONSTRAINT pizarra_reemplazo CHECK ((tipo IS NOT DISTINCT FROM 'reemplazo') = (reemplaza IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS pizarra_cama_ocupada ON public.pizarra_camas (cama) WHERE hasta IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pizarra_una_cama ON public.pizarra_camas (usuario) WHERE hasta IS NULL;
CREATE INDEX IF NOT EXISTS pizarra_periodo ON public.pizarra_camas (desde, hasta);
ALTER TABLE public.pizarra_camas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pizarra_camas FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.pizarra_config (
  unica boolean PRIMARY KEY DEFAULT true CHECK (unica),
  aviso text NOT NULL DEFAULT '',
  tv_codigo uuid NOT NULL DEFAULT gen_random_uuid()
);
-- El televisor entra con el PIN y recibe tv_codigo, que queda guardado en ese equipo. Sin PIN no se puede entrar.
ALTER TABLE public.pizarra_config
  ADD COLUMN IF NOT EXISTS tv_pin text CHECK (tv_pin ~ '^[0-9]{4,8}$'),
  ADD COLUMN IF NOT EXISTS pin_fallos int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pin_fallos_desde timestamptz;
INSERT INTO public.pizarra_config (unica) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE public.pizarra_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pizarra_config FROM anon, authenticated;

-- Persona del directorio que corresponde a un nombre de la Orden del Día. Misma regla que src/lib/sugerenciaGuardia.ts:
-- todas las palabras calzan y, si hay más de una persona, decide la inicial. Null si queda la duda.
CREATE OR REPLACE FUNCTION public._pd_palabras(p text)
RETURNS text[] LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT array_remove(regexp_split_to_array(lower(unaccent(coalesce(p, ''))), '[^a-z0-9]+'), '') $$;

CREATE OR REPLACE FUNCTION public._pd_persona_de(p_nombre text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE t text[] := _pd_palabras(p_nombre); largas text[]; ini text[]; r text[];
BEGIN
  SELECT coalesce(array_agg(x) FILTER (WHERE length(x) > 1), '{}'), coalesce(array_agg(x) FILTER (WHERE length(x) = 1), '{}') INTO largas, ini FROM unnest(t) x;
  IF cardinality(largas) < 2 THEN RETURN NULL; END IF;
  SELECT array_agg(usuario) INTO r FROM usuarios WHERE lista AND largas <@ _pd_palabras(nombre_persona);
  IF cardinality(r) > 1 AND cardinality(ini) > 0 THEN
    SELECT array_agg(u.usuario) INTO r FROM usuarios u WHERE u.usuario = ANY (r) AND NOT EXISTS (
      SELECT 1 FROM unnest(ini) i WHERE NOT EXISTS (SELECT 1 FROM unnest(_pd_palabras(u.nombre_persona)) w WHERE w <> ALL (largas) AND left(w, 1) = i));
  END IF;
  RETURN CASE WHEN cardinality(r) = 1 THEN r[1] END;
END $$;

-- Noche que muestra la pizarra: hasta el mediodía sigue siendo la que empezó ayer.
CREATE OR REPLACE FUNCTION public._pd_pizarra_noche()
RETURNS date LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT (_pd_ahora_chile() - interval '12 hours')::date $$;

-- Turno nocturno de una fecha según la Orden del Día. Un turno especial de ese día reemplaza al de la semana.
-- El grupo no viene en la base: es el número del oficial (201 = grupo 1 … 204 = grupo 4), como en la Orden del Día.
CREATE OR REPLACE FUNCTION public._pd_pizarra_turno(p_fecha date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE d turnos_dia%rowtype; s turnos_semanales%rowtype; v_especial boolean; v_nombres text[]; v_resp text; v_gente jsonb;
BEGIN
  SELECT * INTO s FROM turnos_semanales WHERE p_fecha BETWEEN desde AND hasta ORDER BY desde DESC LIMIT 1;
  SELECT * INTO d FROM turnos_dia WHERE fecha = p_fecha AND tipo = 'Nocturna' LIMIT 1;
  v_especial := FOUND;
  IF v_especial THEN
    v_resp := d.a_cargo; v_nombres := array_remove(ARRAY[d.a_cargo, d.conductor] || d.integrantes, NULL);
  ELSIF s.id IS NOT NULL THEN
    v_resp := s.responsable;
    v_nombres := array_remove(array_prepend(s.responsable, s.integrantes)
      || CASE extract(dow FROM p_fecha)::int WHEN 5 THEN s.refuerzo_viernes WHEN 6 THEN s.refuerzo_sabado END, NULL);
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('nombre', x.n, 'clave', x.c) ORDER BY x.o), '[]'::jsonb) INTO v_gente
    FROM (SELECT DISTINCT ON (coalesce(c, n)) n, c, o FROM (SELECT n, _pd_persona_de(n) c, o FROM unnest(v_nombres) WITH ORDINALITY q(n, o)) y ORDER BY coalesce(c, n), o) x;
  RETURN jsonb_build_object('oficial', s.oficial, 'grupo', CASE WHEN s.oficial ~ '^20[1-9]$' THEN right(s.oficial, 1)::int END,
    'responsable', v_resp, 'responsable_clave', _pd_persona_de(v_resp), 'orden', CASE WHEN v_especial THEN d.orden ELSE s.orden END, 'personas', v_gente);
END $$;

CREATE OR REPLACE FUNCTION public._pd_pizarra_fila(p public.pizarra_camas, p_turno jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object('cama', p.cama, 'clave', p.usuario, 'nombre', coalesce((SELECT nombre_persona FROM usuarios WHERE usuario = p.usuario), p.usuario),
    -- «De turno» depende de la Orden del Día vigente, no de cuándo se anotó.
    'estado', CASE WHEN p_turno->'personas' @> jsonb_build_array(jsonb_build_object('clave', p.usuario)) THEN 'turno'
                   WHEN p.tipo = 'reemplazo' AND p_turno->'personas' @> jsonb_build_array(jsonb_build_object('clave', p.reemplaza)) THEN 'reemplazo' ELSE 'apoyo' END,
    'reemplaza', p.reemplaza, 'reemplaza_nombre', (SELECT nombre_persona FROM usuarios WHERE usuario = p.reemplaza),
    'carros', to_jsonb(p.carros), 'llamados', to_jsonb(p.llamados), 'anotado_en', p.anotado_en,
    'noche', ((p.anotado_en AT TIME ZONE 'America/Santiago') - interval '12 hours')::date)
$$;

CREATE OR REPLACE FUNCTION public._pd_pizarra_datos()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_noche date := _pd_pizarra_noche(); v_turno jsonb := _pd_pizarra_turno(v_noche); d1 date := date_trunc('month', _pd_ahora_chile())::date; d2 date := (d1 + interval '1 month - 1 day')::date;
BEGIN
  RETURN jsonb_build_object('fecha', v_noche, 'turno', v_turno,
    'camas', coalesce((SELECT jsonb_agg(_pd_pizarra_fila(c, v_turno) ORDER BY c.cama) FROM pizarra_camas c WHERE c.hasta IS NULL), '[]'::jsonb),
    'aviso', (SELECT aviso FROM pizarra_config),
    'mes', to_char(d1, 'YYYY-MM'),
    -- Mismo criterio que el resumen anual: partes reales con acto 10-x o 6-x.
    'top_emergencias', coalesce((SELECT jsonb_agg(jsonb_build_object('clave', t.clave, 'nombre', t.nombre, 'n', t.n, 'foto_url', t.foto_url) ORDER BY t.n DESC, t.nombre) FROM (
        SELECT u.usuario clave, u.nombre_persona nombre, u.foto_url, count(DISTINCT p.id) n
          FROM partes_emergencia p JOIN partes_asistencia s ON s.parte_id = p.id JOIN usuarios u ON u.usuario = s.clave
         WHERE NOT p.es_prueba AND p.fecha_inicio BETWEEN d1 AND d2 AND p.tipo_acto ~ '^\s*(10|6)\s*([-–—]|$)'
         GROUP BY 1, 2, 3 ORDER BY 4 DESC, 2 LIMIT 3) t), '[]'::jsonb),
    -- Guardias nocturnas del libro de guardia en que la persona estuvo (las inasistencias no cuentan).
    'top_guardias', coalesce((SELECT jsonb_agg(jsonb_build_object('clave', t.clave, 'nombre', t.nombre, 'n', t.n, 'foto_url', t.foto_url) ORDER BY t.n DESC, t.nombre) FROM (
        SELECT u.usuario clave, u.nombre_persona nombre, u.foto_url, count(DISTINCT g.id) n
          FROM guardias g JOIN guardias_integrantes i ON i.guardia_id = g.id JOIN usuarios u ON u.usuario = i.clave
         WHERE g.tipo = 'Nocturna' AND g.fecha BETWEEN d1 AND d2
           AND NOT (NOT coalesce(i.de_turno, false) AND coalesce(i.observacion, '') ~* '^\s*(falla|injustificad[oa]s?|justificad[oa]s?)(\s|$|[–—:·,-])')
         GROUP BY 1, 2, 3 ORDER BY 4 DESC, 2 LIMIT 3) t), '[]'::jsonb));
END $$;

-- ¿Es el oficial de turno (titular vigente de esa clave de cargo) o el responsable de la Orden del Día?
CREATE OR REPLACE FUNCTION public._pd_pizarra_mando(p_usuario text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT coalesce(t->>'responsable_clave' = p_usuario, false) OR EXISTS (
    SELECT 1 FROM pd_cargo_asignaciones a WHERE a.cargo = t->>'oficial' AND a.usuario = p_usuario
      AND _pd_cargo_rango(a.desde, a.desde_hora, a.hasta, a.hasta_hora) @> _pd_ahora_chile())
  FROM (SELECT _pd_pizarra_turno(_pd_pizarra_noche()) t) x
$$;

CREATE OR REPLACE FUNCTION public.pd_pizarra(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb := _pd_actor(p_token);
BEGIN
  RETURN _pd_pizarra_datos() || jsonb_build_object('mando', _pd_pizarra_mando(a->>'clave'));
END $$;

-- Pantalla de la entrada: solo lectura, con un código propio en vez de la cuenta de alguien.
CREATE OR REPLACE FUNCTION public.pd_pizarra_tv(p_codigo uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pizarra_config WHERE tv_codigo = p_codigo) THEN RAISE EXCEPTION 'El PIN de la pizarra cambió'; END IF;
  RETURN _pd_pizarra_datos();
END $$;

-- PIN → código del televisor. Los errores se devuelven (no se lanzan) para que el conteo de fallos quede guardado:
-- tras 10 fallos en 10 minutos no se aceptan más intentos. Un televisor que ya entró no se ve afectado.
CREATE OR REPLACE FUNCTION public.pd_pizarra_tv_entrar(p_pin text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE c pizarra_config%rowtype;
BEGIN
  SELECT * INTO c FROM pizarra_config FOR UPDATE;
  IF c.pin_fallos_desde IS NULL OR c.pin_fallos_desde < now() - interval '10 minutes' THEN c.pin_fallos := 0; c.pin_fallos_desde := now(); END IF;
  IF c.pin_fallos >= 10 THEN RETURN jsonb_build_object('error', 'Demasiados intentos. Espera 10 minutos.'); END IF;
  IF c.tv_pin IS NULL OR btrim(coalesce(p_pin, '')) <> c.tv_pin THEN
    UPDATE pizarra_config SET pin_fallos = c.pin_fallos + 1, pin_fallos_desde = c.pin_fallos_desde WHERE unica;
    RETURN jsonb_build_object('error', 'PIN incorrecto');
  END IF;
  UPDATE pizarra_config SET pin_fallos = 0, pin_fallos_desde = NULL WHERE unica;
  RETURN jsonb_build_object('codigo', c.tv_codigo);
END $$;

-- Ver el PIN (p_pin null) o cambiarlo. Al cambiarlo, los televisores abiertos vuelven a pedirlo.
DROP FUNCTION IF EXISTS public.pd_pizarra_enlace_tv(uuid, boolean);
CREATE OR REPLACE FUNCTION public.pd_pizarra_pin(p_token uuid, p_pin text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v text;
BEGIN
  PERFORM _pd_exigir_menu(p_token, 'guardias');
  IF p_pin IS NOT NULL THEN
    IF p_pin !~ '^[0-9]{4,8}$' THEN RAISE EXCEPTION 'El PIN debe tener entre 4 y 8 números'; END IF;
    UPDATE pizarra_config SET tv_pin = p_pin, tv_codigo = gen_random_uuid(), pin_fallos = 0, pin_fallos_desde = NULL WHERE unica;
  END IF;
  SELECT tv_pin INTO v FROM pizarra_config;
  RETURN v;
END $$;

-- Comprueba usuario y contraseña con el mismo «login» del portal (incluye sus bloqueos) y descarta la sesión que crea.
CREATE OR REPLACE FUNCTION public._pd_pizarra_identificar(p_usuario text, p_contrasena text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v jsonb; v_u text;
BEGIN
  v := login(p_usuario, p_contrasena);
  DELETE FROM sesiones WHERE token = (v->>'token')::uuid RETURNING usuario INTO v_u;
  IF v_u IS NULL THEN RAISE EXCEPTION 'Usuario o contraseña incorrectos'; END IF;
  RETURN v_u;
END $$;

-- Quién actúa. Con sesión y sin usuario: la persona de la sesión. En el televisor (p_token = tv_codigo) hay que identificarse.
CREATE OR REPLACE FUNCTION public._pd_pizarra_quien(p_token uuid, p_usuario text, p_contrasena text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pizarra_config WHERE tv_codigo = p_token) THEN v_sesion := _pd_actor(p_token)->>'clave'; END IF;
  IF p_usuario IS NULL AND v_sesion IS NOT NULL THEN RETURN v_sesion; END IF;
  RETURN _pd_pizarra_identificar(p_usuario, p_contrasena);
END $$;

-- Anota (o cambia de cama) a quien corresponda. Si no está en la Orden del Día y falta decir cómo viene, no anota:
-- devuelve «falta_tipo» y a quiénes podría reemplazar.
CREATE OR REPLACE FUNCTION public.pd_pizarra_anotar(p_token uuid, p_usuario text, p_contrasena text, p_cama int, p_tipo text DEFAULT NULL, p_reemplaza text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_u text; v_nombre text; v_turno jsonb; v_de_turno boolean; v_ocupa text; v_antes pizarra_camas%rowtype;
BEGIN
  IF p_cama IS NULL OR p_cama NOT BETWEEN 1 AND 11 THEN RAISE EXCEPTION 'Esa cama no existe'; END IF;
  v_u := _pd_pizarra_quien(p_token, p_usuario, p_contrasena);
  SELECT nombre_persona INTO v_nombre FROM usuarios WHERE usuario = v_u;
  LOCK TABLE pizarra_camas IN SHARE ROW EXCLUSIVE MODE; -- dos personas a la vez: gana la primera
  SELECT u.nombre_persona INTO v_ocupa FROM pizarra_camas c JOIN usuarios u ON u.usuario = c.usuario WHERE c.cama = p_cama AND c.hasta IS NULL;
  IF FOUND THEN RAISE EXCEPTION 'La cama % ya la tiene %', p_cama, v_ocupa; END IF;
  SELECT * INTO v_antes FROM pizarra_camas WHERE usuario = v_u AND hasta IS NULL;
  v_turno := _pd_pizarra_turno(_pd_pizarra_noche());
  v_de_turno := v_turno->'personas' @> jsonb_build_array(jsonb_build_object('clave', v_u));

  IF v_de_turno THEN p_tipo := NULL; p_reemplaza := NULL;
  ELSE
    IF p_tipo IS NULL AND v_antes.tipo IS NOT NULL THEN p_tipo := v_antes.tipo; p_reemplaza := v_antes.reemplaza; END IF;
    IF p_tipo IS NULL THEN
      RETURN jsonb_build_object('falta_tipo', true, 'nombre', v_nombre, 'reemplazables', coalesce((
        SELECT jsonb_agg(x ORDER BY o) FROM jsonb_array_elements(v_turno->'personas') WITH ORDINALITY q(x, o)
         WHERE x->>'clave' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pizarra_camas c WHERE c.hasta IS NULL AND c.usuario <> v_u AND x->>'clave' IN (c.usuario, c.reemplaza))), '[]'::jsonb));
    END IF;
    IF p_tipo NOT IN ('apoyo', 'reemplazo') THEN RAISE EXCEPTION 'Indica si vienes de apoyo o de reemplazo'; END IF;
    IF p_tipo = 'apoyo' THEN p_reemplaza := NULL;
    ELSIF p_reemplaza IS NULL OR (v_antes.reemplaza IS DISTINCT FROM p_reemplaza AND NOT v_turno->'personas' @> jsonb_build_array(jsonb_build_object('clave', p_reemplaza))) THEN
      RAISE EXCEPTION 'Elige a quién reemplazas';
    END IF;
    IF p_reemplaza IS NOT NULL AND EXISTS (SELECT 1 FROM pizarra_camas WHERE hasta IS NULL AND usuario <> v_u AND p_reemplaza IN (usuario, reemplaza)) THEN
      RAISE EXCEPTION 'Esa persona ya está anotada o ya tiene reemplazo';
    END IF;
  END IF;

  UPDATE pizarra_camas SET hasta = now() WHERE id = v_antes.id;
  INSERT INTO pizarra_camas (cama, usuario, tipo, reemplaza, carros, llamados, asignado_por, anotado_en)
  VALUES (p_cama, v_u, p_tipo, p_reemplaza, coalesce(v_antes.carros, '{}'), coalesce(v_antes.llamados, '{}'), v_antes.asignado_por, coalesce(v_antes.anotado_en, now()));
  RETURN jsonb_build_object('ok', true, 'nombre', v_nombre, 'cama', p_cama, 'cambio', v_antes.id IS NOT NULL);
END $$;

CREATE OR REPLACE FUNCTION public.pd_pizarra_salir(p_token uuid, p_usuario text, p_contrasena text, p_cama int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_u text; c pizarra_camas%rowtype;
BEGIN
  v_u := _pd_pizarra_quien(p_token, p_usuario, p_contrasena);
  SELECT * INTO c FROM pizarra_camas WHERE cama = p_cama AND hasta IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'La cama % ya está libre', p_cama; END IF;
  IF c.usuario <> v_u THEN RAISE EXCEPTION 'Esta cama es de %. Solo esa persona puede eliminarse.', (SELECT nombre_persona FROM usuarios WHERE usuario = c.usuario); END IF;
  UPDATE pizarra_camas SET hasta = now() WHERE id = c.id;
  RETURN jsonb_build_object('ok', true, 'nombre', (SELECT nombre_persona FROM usuarios WHERE usuario = v_u), 'cama', p_cama);
END $$;

-- Carros y tipos de llamado. p_clave evita asignarle a otra persona si la cama cambió de dueño entre medio.
CREATE OR REPLACE FUNCTION public.pd_pizarra_asignar(p_token uuid, p_clave text, p_carros text[], p_llamados text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb := _pd_actor(p_token); v_ll text[];
BEGIN
  IF NOT _pd_pizarra_mando(a->>'clave') THEN RAISE EXCEPTION 'Solo el oficial de turno o el responsable de la guardia pueden asignar'; END IF;
  IF NOT coalesce(p_carros, '{}') <@ ARRAY['B-2', 'H-2', 'HX-2'] THEN RAISE EXCEPTION 'Carro no válido'; END IF;
  SELECT coalesce(array_agg(DISTINCT left(btrim(x), 30)), '{}') INTO v_ll FROM unnest(coalesce(p_llamados, '{}')) x WHERE btrim(x) <> '';
  IF cardinality(v_ll) > 12 THEN RAISE EXCEPTION 'Son demasiados tipos de llamado'; END IF;
  UPDATE pizarra_camas SET carros = coalesce(p_carros, '{}'), llamados = v_ll, asignado_por = a->>'clave' WHERE usuario = p_clave AND hasta IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Esa persona ya no está en la pizarra'; END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION public.pd_pizarra_aviso(p_token uuid, p_texto text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb := _pd_actor(p_token);
BEGIN
  IF NOT _pd_pizarra_mando(a->>'clave') THEN RAISE EXCEPTION 'Solo el oficial de turno o el responsable de la guardia pueden cambiar el aviso'; END IF;
  UPDATE pizarra_config SET aviso = left(btrim(coalesce(p_texto, '')), 120) WHERE unica;
  RETURN jsonb_build_object('ok', true);
END $$;

-- Quiénes durmieron según la pizarra, para prellenar el libro de guardia: los anotados en algún momento entre las 00:00 y
-- las 06:00 de esa noche (así cuenta quien ya se eliminó en la mañana). Antes de la medianoche, los anotados ahora.
CREATE OR REPLACE FUNCTION public.pd_pizarra_de_noche(p_token uuid, p_fecha date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_turno jsonb; v_ini timestamptz; v_fin timestamptz;
BEGIN
  PERFORM _pd_actor(p_token);
  IF p_fecha IS NULL OR p_fecha > _pd_ahora_chile()::date THEN RETURN jsonb_build_object('responsable_clave', NULL, 'personas', '[]'::jsonb); END IF;
  v_turno := _pd_pizarra_turno(p_fecha);
  v_ini := least((p_fecha + 1)::timestamp AT TIME ZONE 'America/Santiago', now());
  v_fin := least(((p_fecha + 1) + time '06:00') AT TIME ZONE 'America/Santiago', now());
  RETURN jsonb_build_object('responsable_clave', v_turno->'responsable_clave', 'personas', coalesce((
    SELECT jsonb_agg(f ORDER BY (f->>'cama')::int) FROM (
      SELECT DISTINCT ON (c.usuario) _pd_pizarra_fila(c, v_turno) f FROM pizarra_camas c
       WHERE c.desde <= v_fin AND (c.hasta IS NULL OR c.hasta > v_ini) ORDER BY c.usuario, c.desde DESC) x), '[]'::jsonb));
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['_pd_palabras(text)', '_pd_persona_de(text)', '_pd_pizarra_noche()', '_pd_pizarra_turno(date)', '_pd_pizarra_fila(public.pizarra_camas, jsonb)',
    '_pd_pizarra_datos()', '_pd_pizarra_mando(text)', '_pd_pizarra_identificar(text, text)', '_pd_pizarra_quien(uuid, text, text)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM public, anon, authenticated';
  END LOOP;
  FOREACH f IN ARRAY ARRAY['pd_pizarra(uuid)', 'pd_pizarra_tv(uuid)', 'pd_pizarra_tv_entrar(text)', 'pd_pizarra_pin(uuid, text)', 'pd_pizarra_anotar(uuid, text, text, int, text, text)',
    'pd_pizarra_salir(uuid, text, text, int)', 'pd_pizarra_asignar(uuid, text, text[], text[])', 'pd_pizarra_aviso(uuid, text)', 'pd_pizarra_de_noche(uuid, date)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM public';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO anon, authenticated';
  END LOOP;
END $$;
