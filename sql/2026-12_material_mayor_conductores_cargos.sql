-- PortalZweite · Material mayor, conductores habilitados por carro y cargos con permisos configurables (diciembre 2026).
-- Requiere 2026-12_seguridad_y_correcciones.sql. Compatible con la app publicada (solo agrega columnas, tablas y funciones;
-- las funciones existentes que cambian conservan sus parámetros y la forma de su respuesta).

-- ════════════════════════════════ Cargos (roles) ════════════════════════════════
ALTER TABLE public.permisos_rol
  ADD COLUMN IF NOT EXISTS puede_gestionar_material_mayor boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS puede_gestionar_conductores boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admin_menus text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS descripcion text,
  ADD COLUMN IF NOT EXISTS orden integer NOT NULL DEFAULT 100;
UPDATE public.permisos_rol SET
  puede_ver = coalesce(puede_ver, true), puede_editar_basico = coalesce(puede_editar_basico, false),
  puede_agregar_eliminar_material = coalesce(puede_agregar_eliminar_material, false), puede_cambiar_uid_maquina = coalesce(puede_cambiar_uid_maquina, false),
  puede_editar_bitacora = coalesce(puede_editar_bitacora, false), acceso_panel_usuarios = coalesce(acceso_panel_usuarios, false),
  puede_ver_contrasenas = coalesce(puede_ver_contrasenas, false);
UPDATE public.permisos_rol SET puede_gestionar_material_mayor = true, puede_gestionar_conductores = true WHERE rol IN ('Administrador de sistema', 'Oficial');
UPDATE public.permisos_rol SET orden = CASE rol WHEN 'Aspirante' THEN 10 WHEN 'Voluntario' THEN 20 WHEN 'Encargado de material menor' THEN 30 WHEN 'Oficial' THEN 40 WHEN 'Administrador de sistema' THEN 99 ELSE orden END;
-- Renombrar un cargo se propaga a las personas que lo tienen.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_permisos_fkey') THEN
    ALTER TABLE public.usuarios ADD CONSTRAINT usuarios_permisos_fkey FOREIGN KEY (permisos) REFERENCES public.permisos_rol(rol) ON UPDATE CASCADE;
  END IF;
END $$;

-- Permisos que se pueden configurar por cargo (nombre de columna → se valida antes de usar `format(%I)`).
CREATE OR REPLACE FUNCTION public._pd_permisos_cargo()
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['puede_ver','puede_editar_basico','puede_editar_bitacora','puede_agregar_eliminar_material','puede_cambiar_uid_maquina',
               'puede_gestionar_material_mayor','puede_gestionar_conductores','acceso_panel_usuarios','puede_ver_contrasenas'];
$$;
CREATE OR REPLACE FUNCTION public._pd_menus_delegables()
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT ARRAY['estadisticas','emergencias','guardias','auditoria']; $$;

-- Exige sesión y un permiso del cargo; devuelve el actor.
CREATE OR REPLACE FUNCTION public._pd_exigir_permiso(p_token uuid, p_permiso text, p_mensaje text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb;
BEGIN
  a := _pd_actor(p_token);
  IF NOT (a->>'admin')::boolean AND NOT _tiene_permiso(a->>'permisos', p_permiso) THEN RAISE EXCEPTION '%', p_mensaje; END IF;
  RETURN a;
END $$;

-- Menús del panel: los del cargo más los asignados a la persona.
CREATE OR REPLACE FUNCTION public._pd_exigir_menu(p_token uuid, p_menu text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_ok boolean;
BEGIN
  SELECT (u.permisos = 'Administrador de sistema') OR p_menu = ANY (u.admin_menus) OR p_menu = ANY (coalesce(r.admin_menus, '{}'))
    INTO v_ok
    FROM sesiones s JOIN usuarios u ON u.usuario = s.usuario LEFT JOIN permisos_rol r ON r.rol = u.permisos
   WHERE s.token = p_token AND s.expira_en > now();
  IF v_ok IS NOT TRUE THEN RAISE EXCEPTION 'No tienes acceso a este menú del panel de administración'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.pd_admin_menus_de(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_perm text; v_propios text[]; v_rol text[];
BEGIN
  SELECT u.permisos, coalesce(u.admin_menus, '{}'), coalesce(r.admin_menus, '{}') INTO v_perm, v_propios, v_rol
    FROM sesiones s JOIN usuarios u ON u.usuario = s.usuario LEFT JOIN permisos_rol r ON r.rol = u.permisos
   WHERE s.token = p_token AND s.expira_en > now();
  IF v_perm IS NULL THEN RAISE EXCEPTION 'Sesión inválida o expirada'; END IF;
  IF v_perm = 'Administrador de sistema' THEN
    RETURN jsonb_build_object('admin', true, 'menus', to_jsonb(ARRAY['emergencias','guardias','auditoria','personal','estadisticas','cargos']));
  END IF;
  RETURN jsonb_build_object('admin', false,
    'menus', to_jsonb(ARRAY(SELECT DISTINCT m FROM unnest(v_propios || v_rol) m WHERE m = ANY (_pd_menus_delegables()) ORDER BY m)),
    'menus_cargo', to_jsonb(v_rol));
END $$;

-- Lista de cargos con sus permisos. La ven el administrador y quien gestiona usuarios (para elegir el cargo de una persona).
CREATE OR REPLACE FUNCTION public.pd_cargos(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM _pd_exigir_permiso(p_token, 'acceso_panel_usuarios', 'No tienes acceso a los cargos');
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'rol', r.rol, 'descripcion', r.descripcion, 'orden', r.orden, 'sistema', r.rol = 'Administrador de sistema',
      'admin_menus', to_jsonb(r.admin_menus),
      'permisos', (SELECT jsonb_object_agg(k, coalesce((to_jsonb(r)->>k)::boolean, false)) FROM unnest(_pd_permisos_cargo()) k),
      'personas', (SELECT count(*) FROM usuarios u WHERE u.permisos = r.rol)
    ) ORDER BY r.orden, r.rol) FROM permisos_rol r), '[]'::jsonb);
END $$;

-- Crea (p_rol NULL) o edita un cargo. El cargo «Administrador de sistema» siempre tiene todo y no se renombra.
CREATE OR REPLACE FUNCTION public.pd_admin_guardar_cargo(p_token uuid, p_rol text, p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb; v_nombre text; v_antes jsonb; v_menus text[]; k text; v_sets text := '';
BEGIN
  a := _pd_actor(p_token);
  PERFORM _pd_exigir_admin(a);
  v_nombre := btrim(coalesce(p_datos->>'rol', p_rol, ''));
  IF v_nombre = '' OR length(v_nombre) > 60 THEN RAISE EXCEPTION 'Escribe el nombre del cargo (máximo 60 caracteres).'; END IF;
  v_menus := ARRAY(SELECT DISTINCT m FROM jsonb_array_elements_text(coalesce(p_datos->'admin_menus', '[]'::jsonb)) m ORDER BY m);
  IF EXISTS (SELECT 1 FROM unnest(v_menus) m WHERE m <> ALL (_pd_menus_delegables())) THEN
    RAISE EXCEPTION 'Menú del panel no permitido. Opciones: estadísticas, emergencias, guardias y auditoría.';
  END IF;

  IF p_rol IS NULL THEN
    IF EXISTS (SELECT 1 FROM permisos_rol WHERE lower(rol) = lower(v_nombre)) THEN RAISE EXCEPTION 'Ya existe un cargo llamado «%».', v_nombre; END IF;
    INSERT INTO permisos_rol (rol) VALUES (v_nombre);
  ELSE
    SELECT to_jsonb(r) INTO v_antes FROM permisos_rol r WHERE rol = p_rol FOR UPDATE;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'No existe el cargo «%».', p_rol; END IF;
    IF p_rol = 'Administrador de sistema' AND v_nombre <> p_rol THEN RAISE EXCEPTION 'El cargo Administrador de sistema no se puede renombrar.'; END IF;
    IF v_nombre <> p_rol THEN
      IF EXISTS (SELECT 1 FROM permisos_rol WHERE lower(rol) = lower(v_nombre) AND rol <> p_rol) THEN RAISE EXCEPTION 'Ya existe un cargo llamado «%».', v_nombre; END IF;
      UPDATE permisos_rol SET rol = v_nombre WHERE rol = p_rol;           -- usuarios.permisos se actualiza en cascada
      UPDATE sesiones SET permisos = v_nombre WHERE permisos = p_rol;
    END IF;
  END IF;

  UPDATE permisos_rol SET descripcion = nullif(btrim(coalesce(p_datos->>'descripcion', '')), ''),
                          orden = coalesce((p_datos->>'orden')::int, orden) WHERE rol = v_nombre;
  IF v_nombre = 'Administrador de sistema' THEN
    FOREACH k IN ARRAY _pd_permisos_cargo() LOOP v_sets := v_sets || format('%I = true, ', k); END LOOP;
    EXECUTE format('UPDATE permisos_rol SET %s admin_menus = %L WHERE rol = %L', v_sets, '{}', v_nombre);
  ELSE
    FOREACH k IN ARRAY _pd_permisos_cargo() LOOP
      IF p_datos->'permisos' ? k THEN v_sets := v_sets || format('%I = %L, ', k, coalesce((p_datos->'permisos'->>k)::boolean, false)); END IF;
    END LOOP;
    EXECUTE format('UPDATE permisos_rol SET %s admin_menus = %L WHERE rol = %L', v_sets, v_menus, v_nombre);
  END IF;

  PERFORM _pd_audit('cargo', CASE WHEN p_rol IS NULL THEN 'crear' ELSE 'editar' END, v_nombre, a, v_antes,
                    (SELECT to_jsonb(r) FROM permisos_rol r WHERE rol = v_nombre));
  RETURN jsonb_build_object('ok', true, 'rol', v_nombre);
END $$;

-- Elimina un cargo; si tiene personas, se pasan al cargo indicado.
CREATE OR REPLACE FUNCTION public.pd_admin_eliminar_cargo(p_token uuid, p_rol text, p_reasignar text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb; v_antes jsonb; v_n int;
BEGIN
  a := _pd_actor(p_token);
  PERFORM _pd_exigir_admin(a);
  IF p_rol = 'Administrador de sistema' THEN RAISE EXCEPTION 'El cargo Administrador de sistema no se puede eliminar.'; END IF;
  SELECT to_jsonb(r) INTO v_antes FROM permisos_rol r WHERE rol = p_rol FOR UPDATE;
  IF v_antes IS NULL THEN RAISE EXCEPTION 'No existe el cargo «%».', p_rol; END IF;
  SELECT count(*) INTO v_n FROM usuarios WHERE permisos = p_rol;
  IF v_n > 0 THEN
    IF p_reasignar IS NULL OR p_reasignar = p_rol OR NOT EXISTS (SELECT 1 FROM permisos_rol WHERE rol = p_reasignar) THEN
      RAISE EXCEPTION 'El cargo tiene % persona(s): elige a qué cargo pasan.', v_n;
    END IF;
    IF p_reasignar = 'Administrador de sistema' THEN RAISE EXCEPTION 'No se puede pasar a varias personas a Administrador de sistema de una vez.'; END IF;
    UPDATE usuarios SET permisos = p_reasignar WHERE permisos = p_rol;
    UPDATE sesiones SET permisos = p_reasignar WHERE permisos = p_rol;
  END IF;
  DELETE FROM permisos_rol WHERE rol = p_rol;
  PERFORM _pd_audit('cargo', 'eliminar', p_rol, a, v_antes, jsonb_build_object('reasignados', v_n, 'a', p_reasignar));
  RETURN jsonb_build_object('ok', true, 'reasignados', v_n);
END $$;

-- ════════════════════════════════ Material mayor ════════════════════════════════
ALTER TABLE public.maquinas
  ADD COLUMN IF NOT EXISTS tipo text,
  ADD COLUMN IF NOT EXISTS descripcion text,
  ADD COLUMN IF NOT EXISTS marca text,
  ADD COLUMN IF NOT EXISTS modelo text,
  ADD COLUMN IF NOT EXISTS anio integer,
  ADD COLUMN IF NOT EXISTS patente text,
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'en_servicio',
  ADD COLUMN IF NOT EXISTS estado_motivo text,
  ADD COLUMN IF NOT EXISTS estado_desde timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS estado_por text,
  ADD COLUMN IF NOT EXISTS foto_url text,
  ADD COLUMN IF NOT EXISTS observaciones text,
  ADD COLUMN IF NOT EXISTS orden integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS baja_motivo text,
  ADD COLUMN IF NOT EXISTS baja_fecha date,
  ADD COLUMN IF NOT EXISTS creado_en timestamptz NOT NULL DEFAULT now();
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'maquinas_estado_check') THEN
    ALTER TABLE public.maquinas ADD CONSTRAINT maquinas_estado_check CHECK (estado IN ('en_servicio', 'en_reparacion', 'fuera_servicio'));
  END IF;
END $$;
-- Datos actuales de los carros (los mismos que ya usa el parte de emergencia y la ficha de MiCuartel).
UPDATE public.maquinas m SET orden = v.orden, descripcion = coalesce(m.descripcion, v.descr), marca = coalesce(m.marca, v.marca),
       modelo = coalesce(m.modelo, v.modelo), anio = coalesce(m.anio, v.anio), tipo = coalesce(m.tipo, 'Carro bomba')
  FROM (VALUES ('B-2', 10, 'Bomba', 'Renault', 'Camiva Midlum 260', 2008),
               ('HX-2', 20, 'Forestal / multipropósito', 'Iveco Magirus', 'EuroCargo FF 160E30', 2016),
               ('H-2', 30, 'Rescate', 'MAN Magirus', 'TGM 18320', 2022)) v(nombre, orden, descr, marca, modelo, anio)
 WHERE m.nombre = v.nombre;
ALTER TABLE public.maquinas ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.maquinas_estados (
  id bigserial PRIMARY KEY,
  maquina text NOT NULL REFERENCES public.maquinas(nombre) ON UPDATE CASCADE ON DELETE CASCADE,
  fecha timestamptz NOT NULL DEFAULT now(),
  estado_anterior text, estado text NOT NULL, motivo text, clave text, nombre text
);
CREATE INDEX IF NOT EXISTS maquinas_estados_maquina_idx ON public.maquinas_estados (maquina, fecha DESC);
ALTER TABLE public.maquinas_estados ENABLE ROW LEVEL SECURITY;

-- ════════════════════════════════ Conductores habilitados por carro ════════════════════════════════
CREATE TABLE IF NOT EXISTS public.conductores_habilitados (
  usuario text NOT NULL REFERENCES public.usuarios(usuario) ON UPDATE CASCADE ON DELETE CASCADE,
  maquina text NOT NULL REFERENCES public.maquinas(nombre) ON UPDATE CASCADE ON DELETE CASCADE,
  desde date,
  registrado_por text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario, maquina)
);
ALTER TABLE public.conductores_habilitados ENABLE ROW LEVEL SECURITY;
-- Hoy cualquier conductor puede llevar cualquier carro: se parte igual y luego se ajusta carro por carro.
INSERT INTO public.conductores_habilitados (usuario, maquina, registrado_por)
SELECT u.usuario, m.nombre, 'Migración' FROM public.usuarios u CROSS JOIN public.maquinas m
 WHERE u.es_conductor AND m.activa
ON CONFLICT DO NOTHING;

-- `usuarios.es_conductor` queda como reflejo de «tiene al menos una habilitación».
CREATE OR REPLACE FUNCTION public._pd_sync_es_conductor()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE usuarios u SET es_conductor = EXISTS (SELECT 1 FROM conductores_habilitados h WHERE h.usuario = u.usuario)
   WHERE u.usuario IN (SELECT x FROM unnest(ARRAY[
     CASE WHEN TG_OP <> 'DELETE' THEN NEW.usuario END, CASE WHEN TG_OP <> 'INSERT' THEN OLD.usuario END]) x WHERE x IS NOT NULL);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS pd_sync_es_conductor ON public.conductores_habilitados;
CREATE TRIGGER pd_sync_es_conductor AFTER INSERT OR UPDATE OR DELETE ON public.conductores_habilitados
  FOR EACH ROW EXECUTE FUNCTION public._pd_sync_es_conductor();

-- Kilómetros escritos a mano («53.240», «53240 km») → número.
CREATE OR REPLACE FUNCTION public._pd_km(p text)
RETURNS bigint LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') ~ '^[0-9]{1,9}$' THEN regexp_replace(p, '[^0-9]', '', 'g')::bigint END;
$$;
CREATE OR REPLACE FUNCTION public._pd_hoy() RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'America/Santiago')::date $$;

-- Resumen de un carro (para la lista y la ficha).
CREATE OR REPLACE FUNCTION public._pd_carro_json(p_maquina text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'nombre', m.nombre, 'activa', m.activa, 'tipo', m.tipo, 'descripcion', m.descripcion, 'marca', m.marca, 'modelo', m.modelo,
    'anio', m.anio, 'patente', m.patente, 'estado', m.estado, 'estado_motivo', m.estado_motivo, 'estado_desde', m.estado_desde,
    'estado_por', m.estado_por, 'foto_url', m.foto_url, 'observaciones', m.observaciones, 'orden', m.orden,
    'baja_motivo', m.baja_motivo, 'baja_fecha', m.baja_fecha,
    'material', (SELECT jsonb_build_object(
        'total', count(*),
        'no_operativos', count(*) FILTER (WHERE i.estado_operativo IS DISTINCT FROM 'Operativo'),
        'con_carga', count(*) FILTER (WHERE i.requiere_carga),
        'cargas_vencidas', count(*) FILTER (WHERE i.requiere_carga AND i.proxima_intervencion < _pd_hoy()),
        'cargas_por_vencer', count(*) FILTER (WHERE i.requiere_carga AND i.proxima_intervencion BETWEEN _pd_hoy() AND _pd_hoy() + 15))
      FROM inventario_materiales i WHERE i.maquina = m.nombre),
    'conductores', coalesce((SELECT jsonb_agg(h.usuario ORDER BY h.usuario) FROM conductores_habilitados h WHERE h.maquina = m.nombre), '[]'::jsonb),
    'salidas', (SELECT jsonb_build_object(
        'anio', count(*) FILTER (WHERE p.fecha_inicio >= date_trunc('year', _pd_hoy())),
        'mes', count(*) FILTER (WHERE p.fecha_inicio >= date_trunc('month', _pd_hoy())))
      FROM partes_unidades u JOIN partes_emergencia p ON p.id = u.parte_id WHERE u.unidad = m.nombre AND NOT p.es_prueba),
    'ultima_salida', (SELECT jsonb_build_object('parte_id', p.id, 'codigo', p.codigo, 'fecha', p.fecha_inicio, 'tipo_acto', p.tipo_acto, 'conductor', u.conductor)
      FROM partes_unidades u JOIN partes_emergencia p ON p.id = u.parte_id WHERE u.unidad = m.nombre AND NOT p.es_prueba
      ORDER BY p.fecha_inicio DESC, p.hora_inicio DESC NULLS LAST, p.id DESC LIMIT 1),
    'km', (SELECT coalesce(_pd_km(u.km_regreso), _pd_km(u.km_salida))
      FROM partes_unidades u JOIN partes_emergencia p ON p.id = u.parte_id
      WHERE u.unidad = m.nombre AND NOT p.es_prueba AND coalesce(_pd_km(u.km_regreso), _pd_km(u.km_salida)) IS NOT NULL
      ORDER BY p.fecha_inicio DESC, p.id DESC LIMIT 1))
  FROM maquinas m WHERE m.nombre = p_maquina;
$$;

CREATE OR REPLACE FUNCTION public.pd_carros(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM _pd_actor(p_token);
  RETURN coalesce((SELECT jsonb_agg(_pd_carro_json(nombre) ORDER BY NOT activa, orden, nombre) FROM maquinas), '[]'::jsonb);
END $$;

-- Ficha completa: resumen + material por compartimento + conductores + historial de estado + últimas salidas.
CREATE OR REPLACE FUNCTION public.pd_carro_detalle(p_token uuid, p_maquina text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v jsonb;
BEGIN
  PERFORM _pd_actor(p_token);
  v := _pd_carro_json(p_maquina);
  IF v IS NULL THEN RAISE EXCEPTION 'No existe la máquina %', p_maquina; END IF;
  RETURN v || jsonb_build_object(
    'compartimentos', coalesce((SELECT jsonb_agg(jsonb_build_object('cortina', c, 'total', n, 'no_operativos', no) ORDER BY c)
       FROM (SELECT coalesce(nullif(btrim(i.cortina), ''), 'Sin compartimento') c, count(*) n,
                    count(*) FILTER (WHERE i.estado_operativo IS DISTINCT FROM 'Operativo') no
               FROM inventario_materiales i WHERE i.maquina = p_maquina GROUP BY 1) t), '[]'::jsonb),
    'habilitados', coalesce((SELECT jsonb_agg(jsonb_build_object(
         'usuario', h.usuario, 'nombre', u.nombre_persona, 'foto_url', u.foto_url, 'desde', h.desde,
         'conducciones_anio', (SELECT count(*) FROM partes_unidades pu JOIN partes_emergencia p ON p.id = pu.parte_id
                                WHERE pu.unidad = p_maquina AND pu.conductor = h.usuario AND NOT p.es_prueba AND p.fecha_inicio >= date_trunc('year', _pd_hoy())),
         'ultima_conduccion', (SELECT max(p.fecha_inicio) FROM partes_unidades pu JOIN partes_emergencia p ON p.id = pu.parte_id
                                WHERE pu.unidad = p_maquina AND pu.conductor = h.usuario AND NOT p.es_prueba)
       ) ORDER BY u.nombre_persona) FROM conductores_habilitados h JOIN usuarios u ON u.usuario = h.usuario WHERE h.maquina = p_maquina), '[]'::jsonb),
    'historial', coalesce((SELECT jsonb_agg(to_jsonb(e) - 'maquina' ORDER BY e.fecha DESC)
       FROM (SELECT * FROM maquinas_estados WHERE maquina = p_maquina ORDER BY fecha DESC LIMIT 30) e), '[]'::jsonb),
    'ultimas_salidas', coalesce((SELECT jsonb_agg(x ORDER BY x->>'fecha' DESC, (x->>'parte_id')::bigint DESC) FROM (
         SELECT jsonb_build_object('parte_id', p.id, 'codigo', p.codigo, 'fecha', p.fecha_inicio, 'tipo_acto', p.tipo_acto,
                                   'direccion', p.direccion, 'conductor', pu.conductor, 'km_salida', pu.km_salida, 'km_regreso', pu.km_regreso) x
           FROM partes_unidades pu JOIN partes_emergencia p ON p.id = pu.parte_id
          WHERE pu.unidad = p_maquina AND NOT p.es_prueba ORDER BY p.fecha_inicio DESC, p.id DESC LIMIT 15) s), '[]'::jsonb));
END $$;

-- Crear (p_nuevo) o editar los datos de un carro. El nombre no se cambia: es parte del UID del material menor.
CREATE OR REPLACE FUNCTION public.pd_guardar_carro(p_token uuid, p_nuevo boolean, p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb; v_nombre text := upper(btrim(coalesce(p_datos->>'nombre', ''))); v_antes jsonb; v_copiar text := nullif(p_datos->>'copiarDe', ''); v_anio int;
BEGIN
  a := _pd_exigir_permiso(p_token, 'puede_gestionar_material_mayor', 'No tienes permiso para administrar el material mayor');
  IF v_nombre !~ '^[A-Z0-9][A-Z0-9-]{0,9}$' THEN RAISE EXCEPTION 'El nombre del carro debe ser corto, en mayúsculas, como B-2 o RX-2.'; END IF;
  v_anio := nullif(btrim(coalesce(p_datos->>'anio', '')), '')::int;
  IF v_anio IS NOT NULL AND (v_anio < 1900 OR v_anio > extract(year FROM _pd_hoy())::int + 1) THEN RAISE EXCEPTION 'Revisa el año del carro.'; END IF;

  IF p_nuevo THEN
    IF EXISTS (SELECT 1 FROM maquinas WHERE upper(nombre) = v_nombre OR replace(nombre, '-', '') = replace(v_nombre, '-', '')) THEN
      RAISE EXCEPTION 'Ya existe un carro llamado %.', v_nombre;
    END IF;
    -- El nombre sin guion es el prefijo del UID del material: no puede ser el comienzo de otro (B y B2 se confundirían).
    IF EXISTS (SELECT 1 FROM maquinas WHERE left(replace(nombre, '-', ''), length(replace(v_nombre, '-', ''))) = replace(v_nombre, '-', '')
                                         OR left(replace(v_nombre, '-', ''), length(replace(nombre, '-', ''))) = replace(nombre, '-', '')) THEN
      RAISE EXCEPTION 'El nombre % se confunde con otro carro en los códigos del material. Elige otro.', v_nombre;
    END IF;
    INSERT INTO maquinas (nombre, activa, orden) VALUES (v_nombre, true, coalesce((SELECT max(orden) + 10 FROM maquinas), 10));
    IF v_copiar IS NOT NULL THEN
      INSERT INTO categorias (maquina, categoria, iniciales) SELECT v_nombre, categoria, iniciales FROM categorias WHERE maquina = v_copiar;
      INSERT INTO cortinas (maquina, cortina) SELECT v_nombre, cortina FROM cortinas WHERE maquina = v_copiar;
    END IF;
  ELSE
    SELECT to_jsonb(m) INTO v_antes FROM maquinas m WHERE nombre = p_datos->>'nombre' FOR UPDATE;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'No existe la máquina %', p_datos->>'nombre'; END IF;
    v_nombre := p_datos->>'nombre';
  END IF;

  UPDATE maquinas SET
    tipo = nullif(btrim(coalesce(p_datos->>'tipo', '')), ''), descripcion = nullif(btrim(coalesce(p_datos->>'descripcion', '')), ''),
    marca = nullif(btrim(coalesce(p_datos->>'marca', '')), ''), modelo = nullif(btrim(coalesce(p_datos->>'modelo', '')), ''),
    anio = v_anio, patente = nullif(upper(btrim(coalesce(p_datos->>'patente', ''))), ''),
    observaciones = nullif(btrim(coalesce(p_datos->>'observaciones', '')), ''),
    orden = coalesce(nullif(p_datos->>'orden', '')::int, orden)
  WHERE nombre = v_nombre;

  PERFORM _pd_audit('carro', CASE WHEN p_nuevo THEN 'crear' ELSE 'editar' END, v_nombre, a, v_antes, (SELECT to_jsonb(m) FROM maquinas m WHERE nombre = v_nombre));
  RETURN _pd_carro_json(v_nombre);
END $$;

CREATE OR REPLACE FUNCTION public.pd_carro_foto(p_token uuid, p_maquina text, p_url text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb;
BEGIN
  a := _pd_exigir_permiso(p_token, 'puede_gestionar_material_mayor', 'No tienes permiso para administrar el material mayor');
  UPDATE maquinas SET foto_url = nullif(p_url, '') WHERE nombre = p_maquina;
  IF NOT FOUND THEN RAISE EXCEPTION 'No existe la máquina %', p_maquina; END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

-- Cambiar el estado operativo (en servicio, en reparación, fuera de servicio) con motivo; queda en el historial.
CREATE OR REPLACE FUNCTION public.pd_carro_estado(p_token uuid, p_maquina text, p_estado text, p_motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb; v_m maquinas; v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
BEGIN
  a := _pd_exigir_permiso(p_token, 'puede_gestionar_material_mayor', 'No tienes permiso para cambiar el estado de los carros');
  IF p_estado NOT IN ('en_servicio', 'en_reparacion', 'fuera_servicio') THEN RAISE EXCEPTION 'Estado no válido'; END IF;
  IF p_estado <> 'en_servicio' AND v_motivo IS NULL THEN RAISE EXCEPTION 'Indica el motivo.'; END IF;
  SELECT * INTO v_m FROM maquinas WHERE nombre = p_maquina FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No existe la máquina %', p_maquina; END IF;
  IF NOT v_m.activa THEN RAISE EXCEPTION 'El carro % está dado de baja.', p_maquina; END IF;
  UPDATE maquinas SET estado = p_estado, estado_motivo = v_motivo, estado_desde = now(), estado_por = a->>'nombre' WHERE nombre = p_maquina;
  INSERT INTO maquinas_estados (maquina, estado_anterior, estado, motivo, clave, nombre) VALUES (p_maquina, v_m.estado, p_estado, v_motivo, a->>'clave', a->>'nombre');
  PERFORM _pd_audit('carro', 'estado', p_maquina, a, jsonb_build_object('estado', v_m.estado, 'motivo', v_m.estado_motivo), jsonb_build_object('estado', p_estado, 'motivo', v_motivo));
  RETURN _pd_carro_json(p_maquina);
END $$;

-- Dar de baja (o reactivar) un carro. Para darlo de baja no puede tener material menor asignado.
CREATE OR REPLACE FUNCTION public.pd_carro_baja(p_token uuid, p_maquina text, p_baja boolean, p_motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb; v_m maquinas; v_n int; v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
BEGIN
  a := _pd_exigir_permiso(p_token, 'puede_gestionar_material_mayor', 'No tienes permiso para administrar el material mayor');
  SELECT * INTO v_m FROM maquinas WHERE nombre = p_maquina FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No existe la máquina %', p_maquina; END IF;
  IF p_baja THEN
    IF NOT v_m.activa THEN RAISE EXCEPTION 'El carro ya está dado de baja.'; END IF;
    IF v_motivo IS NULL THEN RAISE EXCEPTION 'Indica el motivo de la baja.'; END IF;
    SELECT count(*) INTO v_n FROM inventario_materiales WHERE maquina = p_maquina;
    IF v_n > 0 THEN RAISE EXCEPTION 'El carro aún tiene % ítem(s) de material menor. Muévelos a otro carro o elimínalos antes de darlo de baja.', v_n; END IF;
    UPDATE maquinas SET activa = false, baja_motivo = v_motivo, baja_fecha = _pd_hoy(), estado = 'fuera_servicio', estado_motivo = 'Dado de baja',
                        estado_desde = now(), estado_por = a->>'nombre' WHERE nombre = p_maquina;
    DELETE FROM conductores_habilitados WHERE maquina = p_maquina;
    INSERT INTO maquinas_estados (maquina, estado_anterior, estado, motivo, clave, nombre) VALUES (p_maquina, v_m.estado, 'baja', v_motivo, a->>'clave', a->>'nombre');
  ELSE
    IF v_m.activa THEN RAISE EXCEPTION 'El carro ya está activo.'; END IF;
    UPDATE maquinas SET activa = true, baja_motivo = NULL, baja_fecha = NULL, estado = 'fuera_servicio', estado_motivo = 'Reactivado: revisar antes de ponerlo en servicio',
                        estado_desde = now(), estado_por = a->>'nombre' WHERE nombre = p_maquina;
    INSERT INTO maquinas_estados (maquina, estado_anterior, estado, motivo, clave, nombre) VALUES (p_maquina, 'baja', 'fuera_servicio', coalesce(v_motivo, 'Reactivado'), a->>'clave', a->>'nombre');
  END IF;
  PERFORM _pd_audit('carro', CASE WHEN p_baja THEN 'baja' ELSE 'reactivar' END, p_maquina, a, NULL, jsonb_build_object('motivo', v_motivo));
  RETURN _pd_carro_json(p_maquina);
END $$;

-- Conductores: todas las personas habilitadas con sus carros y su actividad del año.
CREATE OR REPLACE FUNCTION public.pd_conductores(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM _pd_actor(p_token);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'usuario', u.usuario, 'nombre', u.nombre_persona, 'foto_url', u.foto_url, 'categoria', u.categoria,
      'habilitaciones', (SELECT jsonb_agg(jsonb_build_object('maquina', h.maquina, 'desde', h.desde) ORDER BY m.orden, h.maquina)
                           FROM conductores_habilitados h JOIN maquinas m ON m.nombre = h.maquina WHERE h.usuario = u.usuario),
      'conducciones_anio', (SELECT count(*) FROM partes_unidades pu JOIN partes_emergencia p ON p.id = pu.parte_id
                             WHERE pu.conductor = u.usuario AND NOT p.es_prueba AND p.fecha_inicio >= date_trunc('year', _pd_hoy())),
      'ultima_conduccion', (SELECT max(p.fecha_inicio) FROM partes_unidades pu JOIN partes_emergencia p ON p.id = pu.parte_id
                             WHERE pu.conductor = u.usuario AND NOT p.es_prueba)
    ) ORDER BY u.nombre_persona)
    FROM usuarios u WHERE EXISTS (SELECT 1 FROM conductores_habilitados h WHERE h.usuario = u.usuario)), '[]'::jsonb);
END $$;

-- Habilitar o quitar a una persona para conducir un carro.
CREATE OR REPLACE FUNCTION public.pd_habilitar_conductor(p_token uuid, p_usuario text, p_maquina text, p_habilitado boolean, p_desde date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb;
BEGIN
  a := _pd_exigir_permiso(p_token, 'puede_gestionar_conductores', 'No tienes permiso para habilitar conductores');
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE usuario = p_usuario) THEN RAISE EXCEPTION 'No existe la persona %', p_usuario; END IF;
  IF p_habilitado THEN
    IF NOT EXISTS (SELECT 1 FROM maquinas WHERE nombre = p_maquina AND activa) THEN RAISE EXCEPTION 'La máquina % no existe o está dada de baja', p_maquina; END IF;
    INSERT INTO conductores_habilitados (usuario, maquina, desde, registrado_por) VALUES (p_usuario, p_maquina, coalesce(p_desde, _pd_hoy()), a->>'clave')
    ON CONFLICT (usuario, maquina) DO UPDATE SET desde = coalesce(p_desde, conductores_habilitados.desde);
  ELSE
    DELETE FROM conductores_habilitados WHERE usuario = p_usuario AND maquina = p_maquina;
  END IF;
  PERFORM _pd_audit('conductor', CASE WHEN p_habilitado THEN 'habilitar' ELSE 'quitar' END, p_usuario || ' · ' || p_maquina, a, NULL,
                    jsonb_build_object('maquina', p_maquina, 'persona', _pd_persona_nombre(p_usuario), 'desde', p_desde));
  RETURN jsonb_build_object('ok', true);
END $$;

-- Deja a una persona habilitada exactamente en los carros indicados (editor de Personal).
CREATE OR REPLACE FUNCTION public.pd_set_habilitaciones(p_token uuid, p_usuario text, p_maquinas text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a jsonb; v_antes text[]; v_nuevas text[];
BEGIN
  a := _pd_exigir_permiso(p_token, 'puede_gestionar_conductores', 'No tienes permiso para habilitar conductores');
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE usuario = p_usuario) THEN RAISE EXCEPTION 'No existe la persona %', p_usuario; END IF;
  v_nuevas := ARRAY(SELECT DISTINCT m FROM unnest(coalesce(p_maquinas, '{}')) m ORDER BY m);
  IF EXISTS (SELECT 1 FROM unnest(v_nuevas) m WHERE NOT EXISTS (SELECT 1 FROM maquinas WHERE nombre = m AND activa)) THEN
    RAISE EXCEPTION 'Alguna de las máquinas no existe o está dada de baja';
  END IF;
  v_antes := ARRAY(SELECT maquina FROM conductores_habilitados WHERE usuario = p_usuario ORDER BY maquina);
  IF v_antes = v_nuevas THEN RETURN jsonb_build_object('ok', true, 'cambios', false); END IF;
  DELETE FROM conductores_habilitados WHERE usuario = p_usuario AND maquina <> ALL (v_nuevas);
  INSERT INTO conductores_habilitados (usuario, maquina, desde, registrado_por)
  SELECT p_usuario, m, _pd_hoy(), a->>'clave' FROM unnest(v_nuevas) m ON CONFLICT DO NOTHING;
  PERFORM _pd_audit('conductor', 'habilitaciones', p_usuario, a, jsonb_build_object('maquinas', v_antes),
                    jsonb_build_object('maquinas', v_nuevas, 'persona', _pd_persona_nombre(p_usuario)));
  RETURN jsonb_build_object('ok', true, 'cambios', true);
END $$;

-- ════════════════════════════════ Funciones existentes que cambian ════════════════════════════════
-- Datos iniciales: se agrega `carros` (estado de cada carro activo) para el inventario.
CREATE OR REPLACE FUNCTION public.obtener_datos_iniciales(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token);
  IF NOT _tiene_permiso(v_sesion->>'permisos', 'puede_ver') THEN RAISE EXCEPTION 'No tienes permiso para ver el inventario'; END IF;
  RETURN jsonb_build_object(
    'sesion', v_sesion,
    'inventario', (SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM inventario_materiales t),
    'maquinas', (SELECT coalesce(jsonb_agg(nombre ORDER BY orden, nombre), '[]'::jsonb) FROM maquinas WHERE activa),
    'carros', (SELECT coalesce(jsonb_agg(jsonb_build_object('nombre', nombre, 'estado', estado, 'estado_motivo', estado_motivo, 'descripcion', descripcion) ORDER BY orden, nombre), '[]'::jsonb) FROM maquinas WHERE activa),
    'categorias', (SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM categorias t),
    'cortinas', (SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM cortinas t),
    'posiciones', (SELECT coalesce(jsonb_agg(nombre), '[]'::jsonb) FROM posiciones),
    'estados', (SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM opciones_estado t),
    'permisos_rol', (SELECT to_jsonb(p) FROM permisos_rol p WHERE p.rol = v_sesion->>'permisos'));
END $$;

-- Directorio: se agrega `habilitaciones` (persona → carros que puede conducir).
CREATE OR REPLACE FUNCTION public.pd_directorio(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM _pd_actor(p_token);
  RETURN (
    WITH z AS (
      SELECT u.usuario, u.nombre_persona AS nombre, lower(coalesce(u.categoria, '')) AS cat,
             EXISTS (SELECT 1 FROM conductores_habilitados h WHERE h.usuario = u.usuario) AS cond,
             coalesce(u.es_encargado, false) AS jefe,
             jsonb_build_object('clave', u.usuario, 'nombre', u.nombre_persona, 'nombreConClave', u.nombre_persona || ' (' || u.usuario || ')') AS j
        FROM usuarios u WHERE coalesce(u.lista, false)
    )
    SELECT jsonb_build_object(
      'honorarios',   coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE cat = 'honorarios'), '[]'::jsonb),
      'activos',      coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE cat = 'activos'), '[]'::jsonb),
      'confederados', coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE cat = 'confederados'), '[]'::jsonb),
      'aspirantes',   coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE cat = 'aspirantes'), '[]'::jsonb),
      'conductores',  coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE cond), '[]'::jsonb),
      'jefes',        coalesce(jsonb_agg(j ORDER BY nombre) FILTER (WHERE jefe), '[]'::jsonb),
      'todos',        coalesce(jsonb_agg(j ORDER BY nombre), '[]'::jsonb),
      'habilitaciones', coalesce((SELECT jsonb_object_agg(usuario, maquinas) FROM (
          SELECT h.usuario, jsonb_agg(h.maquina ORDER BY h.maquina) maquinas FROM conductores_habilitados h GROUP BY h.usuario) x), '{}'::jsonb)
    ) FROM z
  );
END $$;

-- Gestión de usuarios: nadie que no sea Administrador de sistema puede crear, ascender, editar o eliminar a un administrador
-- (antes, dar «acceso al panel de usuarios» a otro cargo le permitía hacerse administrador). «Es conductor» de la app
-- anterior se traduce a habilitaciones: apagarlo quita todas; encenderlo sin ninguna habilita todos los carros activos.
CREATE OR REPLACE FUNCTION public._pd_exigir_gestion_usuario(p_sesion jsonb, p_objetivo text, p_rol_nuevo text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT _tiene_permiso(p_sesion->>'permisos', 'acceso_panel_usuarios') THEN RAISE EXCEPTION 'No tienes acceso al panel de usuarios'; END IF;
  IF p_sesion->>'permisos' = 'Administrador de sistema' THEN RETURN; END IF;
  IF p_rol_nuevo = 'Administrador de sistema'
     OR EXISTS (SELECT 1 FROM usuarios WHERE usuario = p_objetivo AND permisos = 'Administrador de sistema') THEN
    RAISE EXCEPTION 'Solo un Administrador de sistema puede gestionar a otro administrador';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public._pd_rol_valido(p_rol text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM permisos_rol WHERE rol = p_rol) THEN RAISE EXCEPTION 'El cargo «%» no existe', p_rol; END IF;
END $$;
CREATE OR REPLACE FUNCTION public._pd_conductor_legado(p_usuario text, p_es_conductor boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_es_conductor IS NOT TRUE THEN
    DELETE FROM conductores_habilitados WHERE usuario = p_usuario;
  ELSIF NOT EXISTS (SELECT 1 FROM conductores_habilitados WHERE usuario = p_usuario) THEN
    INSERT INTO conductores_habilitados (usuario, maquina, desde, registrado_por)
    SELECT p_usuario, nombre, _pd_hoy(), 'Panel de personal' FROM maquinas WHERE activa ON CONFLICT DO NOTHING;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.editar_usuario(p_token text, p_usuario text, p_nombre text, p_permisos text, p_contrasena text DEFAULT NULL::text, p_es_encargado boolean DEFAULT false, p_es_conductor boolean DEFAULT false, p_lista boolean DEFAULT true, p_categoria text DEFAULT 'activos'::text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token::uuid);
  PERFORM _pd_exigir_gestion_usuario(v_sesion, p_usuario, p_permisos);
  PERFORM _pd_rol_valido(p_permisos);
  UPDATE usuarios SET nombre_persona = p_nombre, permisos = p_permisos, es_encargado = p_es_encargado, lista = p_lista, categoria = p_categoria,
         contrasena = CASE WHEN p_contrasena IS NOT NULL AND p_contrasena <> '' THEN p_contrasena ELSE contrasena END
   WHERE usuario = p_usuario;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado: %', p_usuario; END IF;
  PERFORM _pd_conductor_legado(p_usuario, p_es_conductor);
END $$;

CREATE OR REPLACE FUNCTION public.editar_usuario(p_token text, p_usuario text, p_nombre text, p_permisos text, p_contrasena text DEFAULT NULL::text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token::uuid);
  PERFORM _pd_exigir_gestion_usuario(v_sesion, p_usuario, p_permisos);
  PERFORM _pd_rol_valido(p_permisos);
  UPDATE usuarios SET nombre_persona = p_nombre, permisos = p_permisos,
         contrasena = CASE WHEN p_contrasena IS NOT NULL AND p_contrasena <> '' THEN p_contrasena ELSE contrasena END
   WHERE usuario = p_usuario;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado: %', p_usuario; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.agregar_usuario(p_token text, p_usuario text, p_nombre text, p_contrasena text, p_permisos text, p_es_encargado boolean DEFAULT false, p_es_conductor boolean DEFAULT false, p_lista boolean DEFAULT true, p_categoria text DEFAULT 'activos'::text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token::uuid);
  PERFORM _pd_exigir_gestion_usuario(v_sesion, NULL, p_permisos);
  PERFORM _pd_rol_valido(p_permisos);
  IF btrim(coalesce(p_usuario, '')) = '' OR coalesce(p_contrasena, '') = '' THEN RAISE EXCEPTION 'Faltan el usuario o la contraseña'; END IF;
  IF EXISTS (SELECT 1 FROM usuarios WHERE usuario = btrim(p_usuario)) THEN RAISE EXCEPTION 'Ya existe el usuario %', btrim(p_usuario); END IF;
  INSERT INTO usuarios (usuario, nombre_persona, contrasena, permisos, es_encargado, lista, categoria)
  VALUES (btrim(p_usuario), p_nombre, p_contrasena, p_permisos, p_es_encargado, p_lista, p_categoria);
  PERFORM _pd_conductor_legado(btrim(p_usuario), p_es_conductor);
END $$;

CREATE OR REPLACE FUNCTION public.agregar_usuario(p_token uuid, p_usuario text, p_nombre text, p_contrasena text, p_permisos text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token);
  PERFORM _pd_exigir_gestion_usuario(v_sesion, NULL, p_permisos);
  PERFORM _pd_rol_valido(p_permisos);
  IF btrim(coalesce(p_usuario, '')) = '' OR coalesce(p_contrasena, '') = '' THEN RAISE EXCEPTION 'Faltan el usuario o la contraseña'; END IF;
  IF EXISTS (SELECT 1 FROM usuarios WHERE usuario = btrim(p_usuario)) THEN RAISE EXCEPTION 'Ya existe el usuario %', btrim(p_usuario); END IF;
  INSERT INTO usuarios (usuario, nombre_persona, contrasena, permisos) VALUES (btrim(p_usuario), p_nombre, p_contrasena, p_permisos);
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.eliminar_usuario(p_token text, p_usuario text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token::uuid);
  PERFORM _pd_exigir_gestion_usuario(v_sesion, p_usuario, NULL);
  IF p_usuario = v_sesion->>'usuario' THEN RAISE EXCEPTION 'No puedes eliminar tu propio usuario'; END IF;
  DELETE FROM sesiones WHERE usuario = p_usuario;
  DELETE FROM usuarios WHERE usuario = p_usuario;
END $$;

CREATE OR REPLACE FUNCTION public.eliminar_usuario(p_token uuid, p_usuario_objetivo text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token);
  PERFORM _pd_exigir_gestion_usuario(v_sesion, p_usuario_objetivo, NULL);
  IF p_usuario_objetivo = v_sesion->>'usuario' THEN RAISE EXCEPTION 'No puedes eliminar tu propio usuario'; END IF;
  DELETE FROM sesiones WHERE usuario = p_usuario_objetivo;
  DELETE FROM usuarios WHERE usuario = p_usuario_objetivo;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado: %', p_usuario_objetivo; END IF;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.restablecer_contrasena(p_token uuid, p_usuario_objetivo text, p_nueva text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb;
BEGIN
  v_sesion := _validar_sesion(p_token);
  PERFORM _pd_exigir_gestion_usuario(v_sesion, p_usuario_objetivo, NULL);
  UPDATE usuarios SET contrasena = p_nueva WHERE usuario = p_usuario_objetivo;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado: %', p_usuario_objetivo; END IF;
  RETURN true;
END $$;

-- ════════════════════════════════ Auditoría y bitácora del inventario ════════════════════════════════
-- La auditoría del inventario estaba vacía: el trigger anterior nunca se conectó (y usaba una columna que no existe).
-- Ahora cada sesión deja su nombre en `pz.actor` y un trigger registra altas, cambios (solo campos modificados) y bajas.
CREATE OR REPLACE FUNCTION public._validar_sesion(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v jsonb;
BEGIN
  SELECT jsonb_build_object('usuario', u.usuario, 'clave', u.usuario, 'nombre', u.nombre_persona, 'permisos', u.permisos)
    INTO v
    FROM sesiones s JOIN usuarios u ON u.usuario = s.usuario
   WHERE s.token = p_token AND s.expira_en > now();
  IF v IS NULL THEN RAISE EXCEPTION 'Sesión inválida o expirada'; END IF;
  PERFORM set_config('pz.actor', coalesce(v->>'nombre', '') || ' (' || (v->>'usuario') || ')', true);
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION public._pd_auditar_inventario()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_actor text := coalesce(nullif(current_setting('pz.actor', true), ''), 'Sistema');
  v_fuera text[] := ARRAY['creado_en','actualizado_en','cant_usos_mes_actual','cant_usos_mes_pasado','enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  a jsonb; d jsonb; k text; antes jsonb := '{}'; despues jsonb := '{}';
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO auditoria_sistema (usuario_responsable, accion, tabla_afectada, registro_afectado, detalles)
    VALUES (v_actor, 'CREAR', 'inventario_materiales', NEW.uid_inventario, jsonb_strip_nulls(to_jsonb(NEW) - v_fuera));
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO auditoria_sistema (usuario_responsable, accion, tabla_afectada, registro_afectado, detalles)
    VALUES (v_actor, 'ELIMINAR', 'inventario_materiales', OLD.uid_inventario, jsonb_strip_nulls(to_jsonb(OLD) - v_fuera));
  ELSE
    a := to_jsonb(OLD) - v_fuera; d := to_jsonb(NEW) - v_fuera;
    FOR k IN SELECT jsonb_object_keys(d) LOOP
      IF a->k IS DISTINCT FROM d->k THEN
        antes := antes || jsonb_build_object(k, a->k); despues := despues || jsonb_build_object(k, d->k);
      END IF;
    END LOOP;
    IF despues <> '{}'::jsonb THEN
      INSERT INTO auditoria_sistema (usuario_responsable, accion, tabla_afectada, registro_afectado, detalles)
      VALUES (v_actor, 'ACTUALIZAR', 'inventario_materiales', NEW.uid_inventario, jsonb_build_object('antes', antes, 'despues', despues));
    END IF;
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS pd_auditar_inventario ON public.inventario_materiales;
CREATE TRIGGER pd_auditar_inventario AFTER INSERT OR UPDATE OR DELETE ON public.inventario_materiales
  FOR EACH ROW EXECUTE FUNCTION public._pd_auditar_inventario();
DROP FUNCTION IF EXISTS public.registrar_cambio_inventario_trigger();

-- Las funciones de auditoría no fijaban search_path (riesgo en funciones SECURITY DEFINER).
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'obtener_auditoria_sistema' LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', f);
  END LOOP;
END $$;

-- Registrar bitácora no revisaba el permiso del cargo: cualquiera con sesión podía hacerlo llamando a la API.
CREATE OR REPLACE FUNCTION public.registrar_bitacora(p_token text, p_uid text, p_datos jsonb)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_sesion jsonb;
  v_nuevo_id int;
  v_fecha date := coalesce(nullif(p_datos->>'fechaRegistro', '')::date, _pd_hoy());
  v_nivel_txt text := nullif(btrim(p_datos->>'nivelCarga'), '');
  v_nivel smallint;
  v_calib text := nullif(btrim(p_datos->>'historialCalibracion'), '');
  v_requiere boolean;
  v_row inventario_materiales;
BEGIN
  v_sesion := _validar_sesion(p_token::uuid);
  IF NOT _tiene_permiso(v_sesion->>'permisos', 'puede_editar_bitacora') THEN RAISE EXCEPTION 'No tienes permiso para registrar en la bitácora'; END IF;
  SELECT requiere_carga INTO v_requiere FROM inventario_materiales WHERE uid_inventario = p_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Material no encontrado'; END IF;
  IF v_fecha > _pd_hoy() THEN RAISE EXCEPTION 'La fecha del registro no puede ser futura'; END IF;
  IF v_nivel_txt IS NOT NULL THEN
    IF v_nivel_txt !~ '^[0-9]{1,3}$' OR v_nivel_txt::int > 100 THEN RAISE EXCEPTION 'El nivel de carga debe ser un número entero entre 0 y 100'; END IF;
    v_nivel := v_nivel_txt::smallint;
  ELSIF v_requiere THEN
    RAISE EXCEPTION 'Este material requiere carga: el nivel de carga (0 a 100) es obligatorio';
  END IF;

  INSERT INTO bitacora_registros (uid_inventario, fecha_registro, ubicacion_actual, nivel_carga, historial_calibracion, ultima_intervencion, proxima_intervencion,
                                  historial_danos, ultimo_uso, ultimo_lavado, observaciones_adicionales, usuario_registro)
  VALUES (p_uid, v_fecha, p_datos->>'ubicacionActual', v_nivel, p_datos->>'historialCalibracion', nullif(p_datos->>'ultimaIntervencion', '')::date,
          nullif(p_datos->>'proximaIntervencion', '')::date, p_datos->>'historialDanos', nullif(p_datos->>'ultimoUso', '')::date,
          nullif(p_datos->>'ultimoLavado', '')::date, p_datos->>'observacionesAdicionales', v_sesion->>'nombre')
  RETURNING id INTO v_nuevo_id;

  UPDATE inventario_materiales SET
    ubicacion_actual = coalesce(nullif(btrim(p_datos->>'ubicacionActual'), ''), ubicacion_actual),
    nivel_carga = CASE WHEN v_nivel IS NOT NULL AND (fecha_ultimo_nivel_carga IS NULL OR v_fecha >= fecha_ultimo_nivel_carga) THEN v_nivel ELSE nivel_carga END,
    fecha_ultimo_nivel_carga = CASE WHEN v_nivel IS NOT NULL AND (fecha_ultimo_nivel_carga IS NULL OR v_fecha >= fecha_ultimo_nivel_carga) THEN v_fecha ELSE fecha_ultimo_nivel_carga END,
    historial_calibracion = coalesce(v_calib, historial_calibracion),
    fecha_ultima_calibracion = CASE WHEN v_calib IS NOT NULL THEN v_fecha ELSE fecha_ultima_calibracion END,
    ultima_intervencion = coalesce(nullif(p_datos->>'ultimaIntervencion', '')::date, ultima_intervencion),
    proxima_intervencion = coalesce(nullif(p_datos->>'proximaIntervencion', '')::date, proxima_intervencion),
    actualizado_en = now()
  WHERE uid_inventario = p_uid
  RETURNING * INTO v_row;

  RETURN json_build_object('success', true, 'id', v_nuevo_id, 'item', to_jsonb(v_row));
END $$;

-- ════════════════════════════════ Permisos de ejecución ════════════════════════════════
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE '\_%' AND p.prokind = 'f'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pd_cargos(uuid), public.pd_admin_guardar_cargo(uuid, text, jsonb), public.pd_admin_eliminar_cargo(uuid, text, text),
  public.pd_carros(uuid), public.pd_carro_detalle(uuid, text), public.pd_guardar_carro(uuid, boolean, jsonb), public.pd_carro_foto(uuid, text, text),
  public.pd_carro_estado(uuid, text, text, text), public.pd_carro_baja(uuid, text, boolean, text), public.pd_conductores(uuid),
  public.pd_habilitar_conductor(uuid, text, text, boolean, date), public.pd_set_habilitaciones(uuid, text, text[])
  TO anon, authenticated;

-- Funciones auxiliares sin search_path fijo (aviso del asesor de seguridad de Supabase).
ALTER FUNCTION public._pd_exigir_admin(jsonb) SET search_path = public;
ALTER FUNCTION public._pd_hoy() SET search_path = public;
ALTER FUNCTION public._pd_km(text) SET search_path = public;
ALTER FUNCTION public._pd_menus_delegables() SET search_path = public;
ALTER FUNCTION public._pd_permisos_cargo() SET search_path = public;
