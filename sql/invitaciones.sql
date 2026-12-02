-- Invitaciones personales: cada voluntario crea su propia contraseña con un enlace o QR de un solo uso.
-- Aplicado en Supabase como migración «invitaciones_personales».
--
-- · El código solo se guarda como hash (SHA-256): quien lea la tabla no puede usarlo.
-- · Al generar una invitación nueva se anulan las anteriores sin usar de esa persona.
-- · Al activar: se cambia la contraseña, la invitación queda usada, se cierran las sesiones abiertas de esa
--   cuenta en otros equipos y se inicia una sesión nueva (misma duración que el ingreso normal: 8 horas).
-- · La contraseña sigue guardándose como hasta ahora (sin cifrar), a pedido del administrador.

CREATE TABLE IF NOT EXISTS public.invitaciones (
  codigo_hash text PRIMARY KEY,
  usuario     text NOT NULL REFERENCES public.usuarios(usuario) ON UPDATE CASCADE ON DELETE CASCADE,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  creado_por  text,
  expira_en   timestamptz NOT NULL,
  usado_en    timestamptz
);
CREATE INDEX IF NOT EXISTS invitaciones_usuario_idx ON public.invitaciones (usuario, creado_en DESC);
ALTER TABLE public.invitaciones ENABLE ROW LEVEL SECURITY;  -- sin políticas: solo se accede por las funciones
REVOKE ALL ON public.invitaciones FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public._inv_hash(p_codigo text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT encode(extensions.digest(upper(btrim(coalesce(p_codigo, ''))), 'sha256'), 'hex')
$$;

-- Genera invitaciones (solo Administrador de sistema). Devuelve los códigos en claro: es la única vez que existen.
CREATE OR REPLACE FUNCTION public.pd_admin_crear_invitaciones(p_token uuid, p_usuarios text[], p_dias integer DEFAULT 7)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_s jsonb; v_dias int := least(greatest(coalesce(p_dias, 7), 1), 30); v_res jsonb := '[]'::jsonb;
        r record; v_codigo text; v_exp timestamptz := now() + make_interval(days => least(greatest(coalesce(p_dias, 7), 1), 30));
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN
    RAISE EXCEPTION 'Solo el Administrador de sistema puede generar invitaciones';
  END IF;
  IF coalesce(array_length(p_usuarios, 1), 0) = 0 THEN RAISE EXCEPTION 'Elige al menos una persona'; END IF;
  FOR r IN SELECT u.usuario, u.nombre_persona FROM usuarios u WHERE u.usuario = ANY (p_usuarios) ORDER BY u.nombre_persona LOOP
    DELETE FROM invitaciones WHERE usuario = r.usuario AND usado_en IS NULL;
    -- 16 caracteres sin letras confusas (0/O, 1/I/L): fácil de dictar si hace falta.
    SELECT string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', (get_byte(b, i) % 31) + 1, 1), '')
      INTO v_codigo FROM (SELECT extensions.gen_random_bytes(16) b) x, generate_series(0, 15) i;
    INSERT INTO invitaciones (codigo_hash, usuario, creado_por, expira_en) VALUES (_inv_hash(v_codigo), r.usuario, v_s->>'usuario', v_exp);
    v_res := v_res || jsonb_build_object('usuario', r.usuario, 'nombre', r.nombre_persona, 'codigo', v_codigo, 'expira_en', v_exp);
  END LOOP;
  INSERT INTO auditoria_pd (entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES ('usuario', 'invitaciones', array_to_string(p_usuarios, ', '), v_s->>'usuario', v_s->>'nombre', NULL,
          jsonb_build_object('usuarios', to_jsonb(p_usuarios), 'dias', v_dias));
  RETURN v_res;
END $$;

-- Estado de la última invitación de cada persona (solo Administrador de sistema).
CREATE OR REPLACE FUNCTION public.pd_admin_invitaciones(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_s jsonb;
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN RAISE EXCEPTION 'Sin permiso'; END IF;
  RETURN coalesce((
    SELECT jsonb_object_agg(i.usuario, jsonb_build_object('creado_en', i.creado_en, 'expira_en', i.expira_en, 'usado_en', i.usado_en,
             'estado', CASE WHEN i.usado_en IS NOT NULL THEN 'usada' WHEN i.expira_en <= now() THEN 'vencida' ELSE 'pendiente' END))
    FROM (SELECT DISTINCT ON (usuario) * FROM invitaciones ORDER BY usuario, creado_en DESC) i), '{}'::jsonb);
END $$;

-- Datos para la pantalla de activación (pública): solo nombre y clave de una invitación válida.
CREATE OR REPLACE FUNCTION public.pd_invitacion_info(p_codigo text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v jsonb;
BEGIN
  SELECT jsonb_build_object('usuario', u.usuario, 'nombre', u.nombre_persona, 'expira_en', i.expira_en) INTO v
    FROM invitaciones i JOIN usuarios u ON u.usuario = i.usuario
   WHERE i.codigo_hash = _inv_hash(p_codigo) AND i.usado_en IS NULL AND i.expira_en > now();
  IF v IS NULL THEN RAISE EXCEPTION 'Esta invitación no es válida, ya se usó o venció. Pide una nueva al administrador.'; END IF;
  RETURN v;
END $$;

-- Activa la cuenta con la contraseña elegida por la persona y deja la sesión iniciada.
CREATE OR REPLACE FUNCTION public.pd_activar_cuenta(p_codigo text, p_contrasena text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_inv invitaciones; v_u usuarios; v_token uuid; v_letras text; v_partes text[]; v_n int;
BEGIN
  SELECT * INTO v_inv FROM invitaciones
   WHERE codigo_hash = _inv_hash(p_codigo) AND usado_en IS NULL AND expira_en > now() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Esta invitación no es válida, ya se usó o venció. Pide una nueva al administrador.'; END IF;
  SELECT * INTO v_u FROM usuarios WHERE usuario = v_inv.usuario;

  IF p_contrasena IS NULL OR length(p_contrasena) < 8 THEN RAISE EXCEPTION 'La contraseña debe tener al menos 8 caracteres.'; END IF;
  v_letras := regexp_replace(lower(unaccent(p_contrasena)), '[^a-z0-9]', '', 'g');
  IF v_letras = regexp_replace(lower(unaccent(v_u.usuario)), '[^a-z0-9]', '', 'g') THEN
    RAISE EXCEPTION 'La contraseña no puede ser tu clave de voluntario.';
  END IF;
  -- Nada de «NombreApellido»: no puede contener tu nombre y uno de tus apellidos.
  v_partes := ARRAY(SELECT p FROM regexp_split_to_table(lower(unaccent(v_u.nombre_persona)), '[^a-z]+') p WHERE length(p) >= 3);
  v_n := coalesce(array_length(v_partes, 1), 0);
  IF v_n >= 2 AND position(v_partes[1] IN v_letras) > 0
     AND EXISTS (SELECT 1 FROM unnest(v_partes[2:v_n]) a WHERE position(a IN v_letras) > 0) THEN
    RAISE EXCEPTION 'No uses tu nombre y apellido como contraseña: es fácil de adivinar.';
  END IF;
  IF v_letras ~ '^(0123456789|12345678|123456789|87654321|11111111|00000000|password|contrasena|bomberos|germania|segunda|zweite|portalzweite)' THEN
    RAISE EXCEPTION 'Esa contraseña es muy fácil de adivinar. Elige otra.';
  END IF;

  UPDATE usuarios SET contrasena = p_contrasena WHERE usuario = v_u.usuario;
  UPDATE invitaciones SET usado_en = now() WHERE codigo_hash = v_inv.codigo_hash;
  DELETE FROM sesiones WHERE usuario = v_u.usuario;
  v_token := gen_random_uuid();
  INSERT INTO sesiones (token, usuario, permisos, expira_en) VALUES (v_token, v_u.usuario, v_u.permisos, now() + interval '8 hours');
  INSERT INTO auditoria_pd (entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES ('usuario', 'activar_cuenta', v_u.usuario, v_u.usuario, v_u.nombre_persona, NULL, jsonb_build_object('invitacion_creada', v_inv.creado_en));
  RETURN jsonb_build_object('token', v_token, 'nombre', v_u.nombre_persona, 'permisos', v_u.permisos);
END $$;

REVOKE ALL ON FUNCTION public._inv_hash(text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.pd_admin_crear_invitaciones(uuid, text[], integer) FROM public;
REVOKE ALL ON FUNCTION public.pd_admin_invitaciones(uuid) FROM public;
REVOKE ALL ON FUNCTION public.pd_invitacion_info(text) FROM public;
REVOKE ALL ON FUNCTION public.pd_activar_cuenta(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.pd_admin_crear_invitaciones(uuid, text[], integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pd_admin_invitaciones(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pd_invitacion_info(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pd_activar_cuenta(text, text) TO anon, authenticated;
