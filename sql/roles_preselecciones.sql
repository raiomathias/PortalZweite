-- PortalZweite · Roles acumulables (Ayudante, Oficial) y preselección de asistencia.
-- Aplicado en Supabase el 18-12-2026 como migración «roles_preselecciones».
--
-- Requiere: sql/asistencia_cuartel.sql (columna partes_asistencia.cuartel). Si no está, se crea igual aquí.
-- Se puede ejecutar más de una vez.
--
-- ROLES
-- · Un rol (pd_roles) es una lista de permisos que el Administrador de sistema edita en el panel.
-- · Cada persona puede tener varios roles (usuarios.roles). Conviven con los menús sueltos (usuarios.admin_menus)
--   y con el rol base de siempre (usuarios.permisos), que no cambia.
-- · Permisos efectivos = menús sueltos ∪ menús de su rol base (permisos_rol.admin_menus, «cargos») ∪ permisos de sus roles.
--   Requiere la tabla permisos_rol con la columna admin_menus (ya existe en la base).
--
-- PRESELECCIÓN DE ASISTENCIA
-- · Un ayudante (permiso «preselecciones») registra a varias personas en una actividad con motivo y tramos
--   de fecha y hora. Quien está preseleccionado recibe lista en todo parte real (no de prueba) cuyo horario
--   se cruza con algún tramo, marcado como «cubrió cuartel» (partes_asistencia.cuartel = true).
-- · Esas filas llevan partes_asistencia.preseleccion_id. Se recalculan solas al crear o editar un parte
--   (disparador diferido, corre al confirmar la transacción) y al crear, editar o borrar una preselección.
-- · Si la persona ya figura en el parte por su cuenta (p. ej. quien crea el parte marcó que fue a la
--   emergencia), no se agrega otra fila.
-- · Quien tiene «emergencias_editar» puede quitar a un preseleccionado de un parte puntual (exclusión).

-- ─────────────────────────── Roles ───────────────────────────

CREATE TABLE IF NOT EXISTS public.pd_roles (
  rol            text PRIMARY KEY,
  nombre         text NOT NULL,
  permisos       text[] NOT NULL DEFAULT '{}',
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pd_roles ENABLE ROW LEVEL SECURITY;  -- sin políticas: solo por funciones
REVOKE ALL ON public.pd_roles FROM anon, authenticated;

INSERT INTO public.pd_roles (rol, nombre, permisos) VALUES
  ('ayudante', 'Ayudante', ARRAY['preselecciones']),
  ('oficial',  'Oficial',  ARRAY['tarjeta_cia'])
ON CONFLICT (rol) DO NOTHING;

ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS roles text[] NOT NULL DEFAULT '{}';

-- Lista cerrada de permisos que se pueden dar a un rol.
CREATE OR REPLACE FUNCTION public._pd_permisos_validos() RETURNS text[]
LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['emergencias','emergencias_editar','guardias','estadisticas','auditoria','tarjeta_cia','preselecciones','preselecciones_todas']
$$;

-- Permisos efectivos de un usuario (sin contar al Administrador de sistema, que tiene todo).
-- «emergencias_editar» incluye ver el menú Emergencias; «preselecciones_todas» incluye «preselecciones».
CREATE OR REPLACE FUNCTION public._pd_permisos_de(p_usuario text) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH base AS (
    SELECT unnest(COALESCE(u.admin_menus, '{}')) p FROM usuarios u WHERE u.usuario = p_usuario
    UNION
    SELECT unnest(COALESCE(pr.admin_menus, '{}')) FROM usuarios u JOIN permisos_rol pr ON pr.rol = u.permisos WHERE u.usuario = p_usuario
    UNION
    SELECT unnest(r.permisos) FROM usuarios u JOIN pd_roles r ON r.rol = ANY (COALESCE(u.roles, '{}')) WHERE u.usuario = p_usuario
  ), ext AS (
    SELECT p FROM base
    UNION SELECT 'emergencias' FROM base WHERE p = 'emergencias_editar'
    UNION SELECT 'preselecciones' FROM base WHERE p = 'preselecciones_todas'
  )
  SELECT COALESCE(array_agg(DISTINCT p ORDER BY p), '{}') FROM ext
$$;

-- ¿Tiene el permiso? (admin siempre sí). Se usa con las columnas de public.sesiones.
CREATE OR REPLACE FUNCTION public._pd_tiene_permiso(p_usuario text, p_rol_base text, p_permiso text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_rol_base = 'Administrador de sistema' OR p_permiso = ANY (public._pd_permisos_de(p_usuario))
$$;

-- Sesión válida con el permiso pedido; devuelve la sesión (_validar_sesion) o lanza error.
CREATE OR REPLACE FUNCTION public._pd_exigir_permiso(p_token uuid, p_permiso text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s jsonb;
BEGIN
  v_s := _validar_sesion(p_token);
  IF NOT public._pd_tiene_permiso(v_s->>'usuario', v_s->>'permisos', p_permiso) THEN
    RAISE EXCEPTION 'No tienes permiso para esta acción';
  END IF;
  RETURN v_s;
END $$;

-- Menús del panel: ahora también cuentan los permisos de los roles (se mantienen los menús del rol base).
CREATE OR REPLACE FUNCTION public._pd_exigir_menu(p_token uuid, p_menu text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_ok boolean;
BEGIN
  SELECT public._pd_tiene_permiso(s.usuario, s.permisos, p_menu)
    INTO v_ok
    FROM public.sesiones s
   WHERE s.token = p_token AND s.expira_en > now();
  IF v_ok IS NOT TRUE THEN
    RAISE EXCEPTION 'No tienes acceso a este menú del panel de administración';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.pd_admin_menus_de(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_perm text; v_usuario text; v_rol text[];
BEGIN
  SELECT s.permisos, s.usuario, COALESCE(pr.admin_menus, '{}') INTO v_perm, v_usuario, v_rol
    FROM public.sesiones s JOIN public.usuarios u ON u.usuario = s.usuario LEFT JOIN public.permisos_rol pr ON pr.rol = u.permisos
   WHERE s.token = p_token AND s.expira_en > now();
  IF v_perm IS NULL THEN RAISE EXCEPTION 'Sesión inválida o expirada'; END IF;
  IF v_perm = 'Administrador de sistema' THEN
    RETURN jsonb_build_object('admin', true,
      'menus', to_jsonb(ARRAY['emergencias','guardias','auditoria','personal','estadisticas','cargos','preselecciones','roles']),
      'permisos', to_jsonb(public._pd_permisos_validos()));
  END IF;
  RETURN jsonb_build_object('admin', false,
    'menus', to_jsonb(ARRAY(SELECT m FROM unnest(public._pd_permisos_de(v_usuario)) m
                            WHERE m = ANY (public._pd_menus_delegables()) OR m = 'preselecciones' ORDER BY m)),
    'menus_cargo', to_jsonb(v_rol),
    'permisos', to_jsonb(public._pd_permisos_de(v_usuario)));
END $$;

-- Roles con sus permisos y personas (solo administrador).
CREATE OR REPLACE FUNCTION public.pd_admin_roles(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s jsonb;
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN RAISE EXCEPTION 'Solo el Administrador de sistema'; END IF;
  RETURN jsonb_build_object(
    'permisos', to_jsonb(public._pd_permisos_validos()),
    'roles', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'rol', r.rol, 'nombre', r.nombre, 'permisos', to_jsonb(r.permisos),
        'personas', COALESCE((SELECT jsonb_agg(u.usuario ORDER BY u.nombre_persona) FROM usuarios u WHERE r.rol = ANY (COALESCE(u.roles, '{}'))), '[]'::jsonb)
      ) ORDER BY r.nombre) FROM pd_roles r), '[]'::jsonb));
END $$;

-- Guarda permisos y personas de un rol (solo administrador). Deja registro en auditoría.
CREATE OR REPLACE FUNCTION public.pd_admin_guardar_rol(p_token uuid, p_rol text, p_permisos text[], p_personas text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s jsonb; v_antes jsonb; v_perm text[]; v_pers text[];
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN RAISE EXCEPTION 'Solo el Administrador de sistema'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pd_roles WHERE rol = p_rol) THEN RAISE EXCEPTION 'No existe el rol %', p_rol; END IF;
  v_perm := ARRAY(SELECT DISTINCT x FROM unnest(COALESCE(p_permisos, '{}')) x ORDER BY x);
  IF EXISTS (SELECT 1 FROM unnest(v_perm) x WHERE x <> ALL (public._pd_permisos_validos())) THEN
    RAISE EXCEPTION 'Permiso no válido';
  END IF;
  v_pers := ARRAY(SELECT DISTINCT x FROM unnest(COALESCE(p_personas, '{}')) x ORDER BY x);
  IF EXISTS (SELECT 1 FROM unnest(v_pers) x WHERE NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.usuario = x)) THEN
    RAISE EXCEPTION 'Hay personas que no existen';
  END IF;

  SELECT jsonb_build_object('permisos', to_jsonb(r.permisos),
           'personas', COALESCE((SELECT jsonb_agg(u.usuario ORDER BY u.usuario) FROM usuarios u WHERE r.rol = ANY (COALESCE(u.roles, '{}'))), '[]'::jsonb))
    INTO v_antes FROM pd_roles r WHERE r.rol = p_rol;

  UPDATE pd_roles SET permisos = v_perm, actualizado_en = now() WHERE rol = p_rol;
  UPDATE usuarios SET roles = array_remove(roles, p_rol) WHERE p_rol = ANY (roles) AND usuario <> ALL (v_pers);
  UPDATE usuarios SET roles = array_append(COALESCE(roles, '{}'), p_rol) WHERE usuario = ANY (v_pers) AND NOT (p_rol = ANY (COALESCE(roles, '{}')));

  INSERT INTO auditoria_pd (fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'rol', 'editar_rol', p_rol, v_s->>'usuario', v_s->>'nombre', v_antes,
          jsonb_build_object('permisos', to_jsonb(v_perm), 'personas', to_jsonb(v_pers)));
  RETURN jsonb_build_object('ok', true);
END $$;

-- Roles de cada usuario (para la tabla de Personal). Solo administrador.
CREATE OR REPLACE FUNCTION public.pd_admin_roles_usuarios(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s jsonb;
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN RAISE EXCEPTION 'Solo el Administrador de sistema'; END IF;
  RETURN COALESCE((SELECT jsonb_object_agg(usuario, to_jsonb(roles)) FROM usuarios WHERE COALESCE(cardinality(roles), 0) > 0), '{}'::jsonb);
END $$;

-- ───────────────────── Preselección de asistencia ─────────────────────

ALTER TABLE public.partes_asistencia ADD COLUMN IF NOT EXISTS cuartel boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.pd_preselecciones (
  id             bigserial PRIMARY KEY,
  motivo         text NOT NULL CHECK (btrim(motivo) <> ''),
  -- Cómo se armó en pantalla (modo, días, horas), para volver a abrirla igual. Los tramos mandan.
  config         jsonb NOT NULL DEFAULT '{}'::jsonb,
  creado_por     text NOT NULL,
  creado_nombre  text,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.pd_preseleccion_tramos (
  id               bigserial PRIMARY KEY,
  preseleccion_id  bigint NOT NULL REFERENCES public.pd_preselecciones(id) ON DELETE CASCADE,
  inicio           timestamp NOT NULL,   -- hora local de Chile
  fin              timestamp NOT NULL,
  CHECK (fin > inicio)
);
CREATE INDEX IF NOT EXISTS pd_preseleccion_tramos_idx ON public.pd_preseleccion_tramos (inicio, fin);
CREATE TABLE IF NOT EXISTS public.pd_preseleccion_personas (
  preseleccion_id  bigint NOT NULL REFERENCES public.pd_preselecciones(id) ON DELETE CASCADE,
  clave            text NOT NULL REFERENCES public.usuarios(usuario) ON UPDATE CASCADE ON DELETE CASCADE,
  PRIMARY KEY (preseleccion_id, clave)
);
-- Preseleccionados que un editor de emergencias quitó de un parte puntual.
CREATE TABLE IF NOT EXISTS public.pd_preseleccion_exclusiones (
  parte_id   bigint NOT NULL REFERENCES public.partes_emergencia(id) ON DELETE CASCADE,
  clave      text NOT NULL,
  creado_por text,
  creado_en  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (parte_id, clave)
);
ALTER TABLE public.pd_preselecciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pd_preseleccion_tramos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pd_preseleccion_personas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pd_preseleccion_exclusiones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pd_preselecciones, public.pd_preseleccion_tramos, public.pd_preseleccion_personas, public.pd_preseleccion_exclusiones FROM anon, authenticated;

ALTER TABLE public.partes_asistencia
  ADD COLUMN IF NOT EXISTS preseleccion_id bigint REFERENCES public.pd_preselecciones(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS partes_asistencia_presel_idx ON public.partes_asistencia (preseleccion_id) WHERE preseleccion_id IS NOT NULL;

-- Horario de un parte: [inicio, fin] en hora local. Sin término: solo el instante de inicio.
-- Término menor que inicio: terminó al día siguiente. Sin hora de inicio: el día completo.
CREATE OR REPLACE FUNCTION public._pd_horario_parte(p_fecha date, p_hi time, p_ht time, OUT inicio timestamp, OUT fin timestamp)
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_hi IS NULL THEN p_fecha::timestamp ELSE p_fecha + p_hi END,
         CASE WHEN p_hi IS NULL THEN p_fecha + time '23:59:59'
              WHEN p_ht IS NULL THEN p_fecha + p_hi
              WHEN p_ht < p_hi THEN p_fecha + 1 + p_ht
              ELSE p_fecha + p_ht END
$$;

-- Personas preseleccionadas para un horario (sin contar exclusiones). Una fila por persona.
CREATE OR REPLACE FUNCTION public._pd_preseleccionados(p_inicio timestamp, p_fin timestamp)
RETURNS TABLE (clave text, preseleccion_id bigint, motivo text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT ON (pp.clave) pp.clave, ps.id, ps.motivo
    FROM pd_preseleccion_tramos t
    JOIN pd_preselecciones ps ON ps.id = t.preseleccion_id
    JOIN pd_preseleccion_personas pp ON pp.preseleccion_id = ps.id
   WHERE t.inicio <= p_fin AND t.fin >= p_inicio
   ORDER BY pp.clave, ps.id
$$;

-- Recalcula las filas de preselección de un parte. Idempotente.
CREATE OR REPLACE FUNCTION public._pd_sync_preselecciones(p_parte bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_p partes_emergencia%ROWTYPE; h record;
BEGIN
  -- Evita repetir el cálculo del mismo parte en la misma transacción (y que se llame a sí mismo).
  IF current_setting('pd_presel.p' || p_parte, true) = txid_current()::text THEN RETURN; END IF;
  PERFORM set_config('pd_presel.p' || p_parte, txid_current()::text, true);

  SELECT * INTO v_p FROM partes_emergencia WHERE id = p_parte;
  IF NOT FOUND THEN RETURN; END IF;
  IF v_p.es_prueba OR v_p.fecha_inicio IS NULL THEN
    DELETE FROM partes_asistencia WHERE parte_id = p_parte AND preseleccion_id IS NOT NULL;
    RETURN;
  END IF;
  h := public._pd_horario_parte(v_p.fecha_inicio, v_p.hora_inicio, v_p.hora_termino);

  -- Fuera: ya no preseleccionados, excluidos, o que ya figuran en el parte por su cuenta.
  DELETE FROM partes_asistencia a
   WHERE a.parte_id = p_parte AND a.preseleccion_id IS NOT NULL
     AND (NOT EXISTS (SELECT 1 FROM _pd_preseleccionados(h.inicio, h.fin) x WHERE x.clave = a.clave AND x.preseleccion_id = a.preseleccion_id)
          OR EXISTS (SELECT 1 FROM pd_preseleccion_exclusiones e WHERE e.parte_id = p_parte AND e.clave = a.clave)
          OR EXISTS (SELECT 1 FROM partes_asistencia o WHERE o.parte_id = p_parte AND o.clave = a.clave AND o.preseleccion_id IS NULL));

  -- Dentro: preseleccionados que aún no figuran.
  INSERT INTO partes_asistencia (parte_id, clave, nombre, categoria, cuartel, preseleccion_id)
  SELECT p_parte, x.clave, u.nombre_persona, COALESCE(u.categoria, 'activos'), true, x.preseleccion_id
    FROM _pd_preseleccionados(h.inicio, h.fin) x
    JOIN usuarios u ON u.usuario = x.clave
   WHERE NOT EXISTS (SELECT 1 FROM partes_asistencia o WHERE o.parte_id = p_parte AND o.clave = x.clave)
     AND NOT EXISTS (SELECT 1 FROM pd_preseleccion_exclusiones e WHERE e.parte_id = p_parte AND e.clave = x.clave);
END $$;

-- Disparadores diferidos: corren al confirmar, cuando el parte y su asistencia ya quedaron escritos
-- (las funciones de guardado borran y vuelven a insertar la asistencia).
CREATE OR REPLACE FUNCTION public._pd_trg_presel_parte() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._pd_sync_preselecciones(NEW.id);
  RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION public._pd_trg_presel_asistencia() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._pd_sync_preselecciones(COALESCE(NEW.parte_id, OLD.parte_id));
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS pd_presel_parte ON public.partes_emergencia;
CREATE CONSTRAINT TRIGGER pd_presel_parte AFTER INSERT OR UPDATE ON public.partes_emergencia
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public._pd_trg_presel_parte();
DROP TRIGGER IF EXISTS pd_presel_asistencia ON public.partes_asistencia;
CREATE CONSTRAINT TRIGGER pd_presel_asistencia AFTER INSERT OR DELETE ON public.partes_asistencia
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public._pd_trg_presel_asistencia();

-- Partes afectados por un conjunto de tramos.
CREATE OR REPLACE FUNCTION public._pd_partes_en_tramos(p_preseleccion bigint)
RETURNS SETOF bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id FROM partes_emergencia p
   CROSS JOIN LATERAL public._pd_horario_parte(p.fecha_inicio, p.hora_inicio, p.hora_termino) h
   WHERE NOT p.es_prueba AND p.fecha_inicio IS NOT NULL
     AND EXISTS (SELECT 1 FROM pd_preseleccion_tramos t WHERE t.preseleccion_id = p_preseleccion AND t.inicio <= h.fin AND t.fin >= h.inicio)
$$;

-- JSON de una preselección.
CREATE OR REPLACE FUNCTION public._pd_preseleccion_json(p_id bigint, p_usuario text, p_puede_todas boolean)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'id', ps.id, 'motivo', ps.motivo, 'config', ps.config,
    'creado_por', ps.creado_por, 'creado_nombre', ps.creado_nombre, 'creado_en', ps.creado_en, 'actualizado_en', ps.actualizado_en,
    'puede_editar', p_puede_todas OR ps.creado_por = p_usuario,
    'personas', COALESCE((SELECT jsonb_agg(jsonb_build_object('clave', u.usuario, 'nombre', u.nombre_persona) ORDER BY u.nombre_persona)
                          FROM pd_preseleccion_personas pp JOIN usuarios u ON u.usuario = pp.clave WHERE pp.preseleccion_id = ps.id), '[]'::jsonb),
    'tramos', COALESCE((SELECT jsonb_agg(jsonb_build_object('inicio', to_char(t.inicio, 'YYYY-MM-DD"T"HH24:MI'), 'fin', to_char(t.fin, 'YYYY-MM-DD"T"HH24:MI')) ORDER BY t.inicio)
                        FROM pd_preseleccion_tramos t WHERE t.preseleccion_id = ps.id), '[]'::jsonb),
    'partes', (SELECT count(DISTINCT a.parte_id) FROM partes_asistencia a WHERE a.preseleccion_id = ps.id))
  FROM pd_preselecciones ps WHERE ps.id = p_id
$$;

-- Lista de preselecciones cuyo rango toca [desde, hasta] (fechas; nulas = todas).
CREATE OR REPLACE FUNCTION public.pd_preselecciones_listar(p_token uuid, p_desde date, p_hasta date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s jsonb; v_todas boolean;
BEGIN
  v_s := public._pd_exigir_permiso(p_token, 'preselecciones');
  v_todas := public._pd_tiene_permiso(v_s->>'usuario', v_s->>'permisos', 'preselecciones_todas');
  RETURN COALESCE((
    SELECT jsonb_agg(public._pd_preseleccion_json(x.id, v_s->>'usuario', v_todas) ORDER BY x.ini DESC, x.id DESC)
      FROM (SELECT ps.id, min(t.inicio) ini, max(t.fin) fin
              FROM pd_preselecciones ps JOIN pd_preseleccion_tramos t ON t.preseleccion_id = ps.id
             GROUP BY ps.id) x
     WHERE (p_hasta IS NULL OR x.ini < p_hasta + 1) AND (p_desde IS NULL OR x.fin >= p_desde::timestamp)
  ), '[]'::jsonb);
END $$;

-- Crea o edita. p_datos: { id?, motivo, config, personas: [clave], tramos: [{inicio, fin}] } con fechas «YYYY-MM-DDTHH:MI».
CREATE OR REPLACE FUNCTION public.pd_preseleccion_guardar(p_token uuid, p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s jsonb; v_todas boolean; v_id bigint; v_antes jsonb; v_motivo text; v_pers text[]; v_afect bigint[]; v_parte bigint; n int;
BEGIN
  v_s := public._pd_exigir_permiso(p_token, 'preselecciones');
  v_todas := public._pd_tiene_permiso(v_s->>'usuario', v_s->>'permisos', 'preselecciones_todas');
  v_id := NULLIF(p_datos->>'id', '')::bigint;
  v_motivo := btrim(COALESCE(p_datos->>'motivo', ''));
  IF v_motivo = '' THEN RAISE EXCEPTION 'Indica el motivo'; END IF;
  v_pers := ARRAY(SELECT DISTINCT x FROM jsonb_array_elements_text(COALESCE(p_datos->'personas', '[]'::jsonb)) x);
  IF cardinality(v_pers) = 0 THEN RAISE EXCEPTION 'Elige al menos una persona'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_pers) x WHERE NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.usuario = x)) THEN
    RAISE EXCEPTION 'Hay personas que no existen en el directorio';
  END IF;
  SELECT count(*) INTO n FROM jsonb_array_elements(COALESCE(p_datos->'tramos', '[]'::jsonb));
  IF n = 0 THEN RAISE EXCEPTION 'Indica al menos un día u horario'; END IF;
  IF n > 400 THEN RAISE EXCEPTION 'Demasiados tramos (máximo 400)'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_datos->'tramos') t WHERE (t->>'fin')::timestamp <= (t->>'inicio')::timestamp) THEN
    RAISE EXCEPTION 'Cada horario debe terminar después de empezar';
  END IF;

  IF v_id IS NOT NULL THEN
    SELECT public._pd_preseleccion_json(v_id, v_s->>'usuario', v_todas) INTO v_antes;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'La preselección ya no existe'; END IF;
    IF NOT (v_antes->>'puede_editar')::boolean THEN RAISE EXCEPTION 'Solo puedes editar tus propias preselecciones'; END IF;
    v_afect := ARRAY(SELECT DISTINCT parte_id FROM partes_asistencia WHERE preseleccion_id = v_id);
    UPDATE pd_preselecciones SET motivo = v_motivo, config = COALESCE(p_datos->'config', '{}'::jsonb), actualizado_en = now() WHERE id = v_id;
    DELETE FROM pd_preseleccion_tramos WHERE preseleccion_id = v_id;
    DELETE FROM pd_preseleccion_personas WHERE preseleccion_id = v_id;
  ELSE
    INSERT INTO pd_preselecciones (motivo, config, creado_por, creado_nombre)
    VALUES (v_motivo, COALESCE(p_datos->'config', '{}'::jsonb), v_s->>'usuario', v_s->>'nombre') RETURNING id INTO v_id;
    v_afect := '{}';
  END IF;

  INSERT INTO pd_preseleccion_tramos (preseleccion_id, inicio, fin)
  SELECT v_id, (t->>'inicio')::timestamp, (t->>'fin')::timestamp FROM jsonb_array_elements(p_datos->'tramos') t;
  INSERT INTO pd_preseleccion_personas (preseleccion_id, clave) SELECT v_id, x FROM unnest(v_pers) x;

  -- Partes de antes y de ahora: se recalculan todos (también los ya creados).
  FOR v_parte IN SELECT DISTINCT y FROM (SELECT unnest(v_afect) y UNION SELECT public._pd_partes_en_tramos(v_id)) z LOOP
    PERFORM public._pd_sync_preselecciones(v_parte);
  END LOOP;

  INSERT INTO auditoria_pd (fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'preseleccion', CASE WHEN v_antes IS NULL THEN 'crear' ELSE 'editar' END, v_id::text,
          v_s->>'usuario', v_s->>'nombre', v_antes, public._pd_preseleccion_json(v_id, v_s->>'usuario', v_todas));
  RETURN public._pd_preseleccion_json(v_id, v_s->>'usuario', v_todas);
END $$;

-- Borra una preselección: sus personas salen de todos los partes donde estaban por ella.
CREATE OR REPLACE FUNCTION public.pd_preseleccion_eliminar(p_token uuid, p_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s jsonb; v_todas boolean; v_antes jsonb; v_afect bigint[]; v_parte bigint;
BEGIN
  v_s := public._pd_exigir_permiso(p_token, 'preselecciones');
  v_todas := public._pd_tiene_permiso(v_s->>'usuario', v_s->>'permisos', 'preselecciones_todas');
  v_antes := public._pd_preseleccion_json(p_id, v_s->>'usuario', v_todas);
  IF v_antes IS NULL THEN RAISE EXCEPTION 'La preselección ya no existe'; END IF;
  IF NOT (v_antes->>'puede_editar')::boolean THEN RAISE EXCEPTION 'Solo puedes borrar tus propias preselecciones'; END IF;
  v_afect := ARRAY(SELECT DISTINCT parte_id FROM partes_asistencia WHERE preseleccion_id = p_id);
  DELETE FROM pd_preselecciones WHERE id = p_id;  -- en cascada: tramos, personas y filas en partes
  -- Otra preselección vigente puede seguir cubriendo a esas personas.
  FOREACH v_parte IN ARRAY v_afect LOOP
    PERFORM set_config('pd_presel.p' || v_parte, '', true);
    PERFORM public._pd_sync_preselecciones(v_parte);
  END LOOP;
  INSERT INTO auditoria_pd (fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'preseleccion', 'eliminar', p_id::text, v_s->>'usuario', v_s->>'nombre', v_antes, NULL);
  RETURN jsonb_build_object('ok', true, 'partes', cardinality(v_afect));
END $$;

-- Para el formulario de un parte nuevo: quiénes quedarán con lista por preselección en ese horario.
CREATE OR REPLACE FUNCTION public.pd_preseleccionados_para(p_token uuid, p_fecha date, p_hora_inicio text, p_hora_termino text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE h record;
BEGIN
  PERFORM _validar_sesion(p_token);
  IF p_fecha IS NULL THEN RETURN '[]'::jsonb; END IF;
  h := public._pd_horario_parte(p_fecha, NULLIF(p_hora_inicio, '')::time, NULLIF(p_hora_termino, '')::time);
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('clave', x.clave, 'nombre', u.nombre_persona, 'categoria', COALESCE(u.categoria, 'activos'),
                                        'preseleccion_id', x.preseleccion_id, 'motivo', x.motivo) ORDER BY u.nombre_persona)
      FROM public._pd_preseleccionados(h.inicio, h.fin) x JOIN usuarios u ON u.usuario = x.clave), '[]'::jsonb);
END $$;

-- Quitar (o volver a poner) a un preseleccionado de un parte puntual. Requiere «emergencias_editar».
CREATE OR REPLACE FUNCTION public.pd_preseleccion_excluir(p_token uuid, p_parte bigint, p_clave text, p_excluir boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s jsonb;
BEGIN
  v_s := public._pd_exigir_permiso(p_token, 'emergencias_editar');
  IF NOT EXISTS (SELECT 1 FROM partes_emergencia WHERE id = p_parte) THEN RAISE EXCEPTION 'No existe el parte'; END IF;
  IF p_excluir THEN
    INSERT INTO pd_preseleccion_exclusiones (parte_id, clave, creado_por) VALUES (p_parte, p_clave, v_s->>'usuario') ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM pd_preseleccion_exclusiones WHERE parte_id = p_parte AND clave = p_clave;
  END IF;
  PERFORM public._pd_sync_preselecciones(p_parte);
  INSERT INTO auditoria_pd (fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'parte', CASE WHEN p_excluir THEN 'quitar_preseleccionado' ELSE 'restaurar_preseleccionado' END, p_parte::text,
          v_s->>'usuario', v_s->>'nombre', NULL, jsonb_build_object('clave', p_clave));
  RETURN jsonb_build_object('ok', true);
END $$;

-- ─────────────── Permisos nuevos en funciones que ya existen ───────────────
-- Se cambia solo la comprobación de administrador por la de permiso, sin tocar el resto del cuerpo
-- (otras migraciones pueden haberlas cambiado). Si el texto buscado no está, se avisa y se deja igual.
DO $$
DECLARE r record; d text; n text;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      -- Editar partes: «emergencias_editar».
      ('pd_admin_obtener_parte', $a$AND permisos = 'Administrador de sistema'$a$, $b$AND public._pd_tiene_permiso(usuario, permisos, 'emergencias_editar')$b$),
      ('pd_admin_guardar_parte', $a$AND permisos = 'Administrador de sistema'$a$, $b$AND public._pd_tiene_permiso(usuario, permisos, 'emergencias_editar')$b$),
      -- Tarjeta «La Segunda en el año»: también con «tarjeta_cia» o «estadisticas» de un rol.
      ('pd_resumen_cia', $a$OR a->>'permisos' = 'Oficial'$a$,
                         $b$OR a->>'permisos' = 'Oficial' OR 'tarjeta_cia' = ANY (public._pd_permisos_de(a->>'clave')) OR 'estadisticas' = ANY (public._pd_permisos_de(a->>'clave'))$b$)
    ) v(fn, buscar, poner)
  LOOP
    SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.proname = r.fn AND p.pronamespace = 'public'::regnamespace LIMIT 1;
    IF d IS NULL THEN RAISE NOTICE 'No existe %', r.fn; CONTINUE; END IF;
    IF position(r.poner IN d) > 0 THEN CONTINUE; END IF;  -- ya aplicado
    IF position(r.buscar IN d) = 0 THEN RAISE WARNING 'No se encontró el texto a cambiar en %', r.fn; CONTINUE; END IF;
    n := replace(d, r.buscar, r.poner);
    EXECUTE n;
  END LOOP;
END $$;
