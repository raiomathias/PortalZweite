-- PortalZweite · Seguridad y correcciones (diciembre 2026). Compatible con la app publicada.
--
-- 1. Nadie entra a las tablas directamente: anon/authenticated tenían TODOS los privilegios (incl. TRUNCATE) y
--    `inventario_materiales` no tenía RLS. Todo el acceso pasa por funciones SECURITY DEFINER que validan la sesión.
-- 2. Las funciones auxiliares (_*) ya no se pueden llamar desde fuera.
-- 3. La sesión usa el rol ACTUAL del usuario (antes, si se le quitaba un permiso, lo conservaba hasta 8 horas).
-- 4. Login con mensaje único («Usuario o contraseña incorrectos») y limpieza de sesiones vencidas.
-- 5. Numeración de UID: después de mover un material entre carros (UID con prefijo compuesto, p. ej. B2H20001),
--    agregar material al carro de destino fallaba al convertir «H20001» a número.
-- 6. Mover material conserva su bitácora (antes quedaba huérfana con el UID anterior).
-- 7. Tiempo real del inventario: aviso por Broadcast (sin datos) en vez de postgres_changes, que no llegaba porque
--    anon no puede (ni debe) leer la tabla.

-- ── 1. Tablas ──
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER TABLE public.inventario_materiales ENABLE ROW LEVEL SECURITY;

-- ── 3. Sesión con el rol vigente ──
CREATE OR REPLACE FUNCTION public._validar_sesion(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v jsonb;
BEGIN
  SELECT jsonb_build_object('usuario', u.usuario, 'clave', u.usuario, 'nombre', u.nombre_persona, 'permisos', u.permisos)
    INTO v
    FROM sesiones s JOIN usuarios u ON u.usuario = s.usuario
   WHERE s.token = p_token AND s.expira_en > now();
  IF v IS NULL THEN RAISE EXCEPTION 'Sesión inválida o expirada'; END IF;
  RETURN v;
END $$;

-- ── 4. Login ──
CREATE OR REPLACE FUNCTION public.login(p_usuario text, p_contrasena text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_u usuarios; v_token uuid;
BEGIN
  DELETE FROM sesiones WHERE expira_en < now() - interval '1 day';
  SELECT * INTO v_u FROM usuarios WHERE usuario = btrim(p_usuario);
  IF NOT FOUND OR v_u.contrasena IS DISTINCT FROM p_contrasena THEN
    RAISE EXCEPTION 'Usuario o contraseña incorrectos';
  END IF;
  v_token := gen_random_uuid();
  INSERT INTO sesiones (token, usuario, permisos, expira_en) VALUES (v_token, v_u.usuario, v_u.permisos, now() + interval '8 hours');
  RETURN jsonb_build_object('token', v_token, 'nombre', v_u.nombre_persona, 'permisos', v_u.permisos);
END $$;

-- ── 5. Numeración de UID ──
CREATE OR REPLACE FUNCTION public._siguiente_numero_uid_inventario(p_prefijo text)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT coalesce(max(substring(uid_inventario FROM length(p_prefijo) + 1)::int), 0)
    FROM inventario_materiales
   WHERE left(uid_inventario, length(p_prefijo)) = p_prefijo
     AND substring(uid_inventario FROM length(p_prefijo) + 1) ~ '^[0-9]+$';
$$;
CREATE OR REPLACE FUNCTION public._siguiente_numero_uid_categorico(p_prefijo text)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT coalesce(max(substring(uid_categorico FROM length(p_prefijo) + 1)::int), 0)
    FROM inventario_materiales
   WHERE left(uid_categorico, length(p_prefijo)) = p_prefijo
     AND substring(uid_categorico FROM length(p_prefijo) + 1) ~ '^[0-9]+$';
$$;

-- ── 6. Mover material conserva la bitácora ──
CREATE OR REPLACE FUNCTION public.mover_material(p_token uuid, p_uid text, p_maquina_nueva text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_sesion jsonb; v_actual inventario_materiales; v_prefijo text; v_uid text; v_ini text; v_cat text; v_row inventario_materiales;
BEGIN
  v_sesion := _validar_sesion(p_token);
  IF NOT _tiene_permiso(v_sesion->>'permisos', 'puede_cambiar_uid_maquina') THEN
    RAISE EXCEPTION 'No tienes permiso para mover materiales de maquina';
  END IF;
  SELECT * INTO v_actual FROM inventario_materiales WHERE uid_inventario = p_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'UID no encontrado: %', p_uid; END IF;
  IF v_actual.maquina = p_maquina_nueva THEN RAISE EXCEPTION 'El material ya pertenece a la maquina %', p_maquina_nueva; END IF;
  IF NOT EXISTS (SELECT 1 FROM maquinas WHERE nombre = p_maquina_nueva AND activa) THEN
    RAISE EXCEPTION 'La máquina % no existe o está dada de baja', p_maquina_nueva;
  END IF;

  v_prefijo := replace(p_maquina_nueva, '-', '') || replace(v_actual.maquina, '-', '');
  v_uid := v_prefijo || lpad((_siguiente_numero_uid_inventario(v_prefijo) + 1)::text, 4, '0');
  SELECT iniciales INTO v_ini FROM categorias WHERE maquina = p_maquina_nueva AND categoria = v_actual.categoria;
  IF v_ini IS NULL THEN
    RAISE EXCEPTION 'La categoria "%" no esta configurada para la maquina "%"', v_actual.categoria, p_maquina_nueva;
  END IF;
  v_cat := replace(p_maquina_nueva, '-', '') || v_ini || lpad((_siguiente_numero_uid_categorico(replace(p_maquina_nueva, '-', '') || v_ini) + 1)::text, 3, '0');

  UPDATE inventario_materiales SET uid_inventario = v_uid, uid_categorico = v_cat, maquina = p_maquina_nueva, actualizado_en = now()
   WHERE uid_inventario = p_uid RETURNING * INTO v_row;
  UPDATE bitacora_registros SET uid_inventario = v_uid WHERE uid_inventario = p_uid;
  INSERT INTO historial_movimientos (uid_anterior, uid_nuevo, maquina_anterior, maquina_nueva, usuario)
  VALUES (p_uid, v_uid, v_actual.maquina, p_maquina_nueva, v_sesion->>'usuario');
  RETURN to_jsonb(v_row);
END $$;

-- ── 7. Aviso de cambios en tiempo real (sin datos: solo «algo cambió») ──
CREATE OR REPLACE FUNCTION public._pd_avisar_cambio_inventario()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  BEGIN
    PERFORM realtime.send('{}'::jsonb, 'cambio', 'cambios-inventario-global', false);
  EXCEPTION WHEN OTHERS THEN NULL; -- el aviso nunca debe impedir guardar
  END;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS pd_aviso_inventario ON public.inventario_materiales;
CREATE TRIGGER pd_aviso_inventario AFTER INSERT OR UPDATE OR DELETE ON public.inventario_materiales
  FOR EACH STATEMENT EXECUTE FUNCTION public._pd_avisar_cambio_inventario();
DROP TRIGGER IF EXISTS pd_aviso_maquinas ON public.maquinas;
CREATE TRIGGER pd_aviso_maquinas AFTER INSERT OR UPDATE OR DELETE ON public.maquinas
  FOR EACH STATEMENT EXECUTE FUNCTION public._pd_avisar_cambio_inventario();

-- ── 2. Funciones auxiliares: solo se usan desde otras funciones ──
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE '\_%' AND p.prokind = 'f'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
DO $$ BEGIN
  IF to_regprocedure('public.registrar_cambio_inventario_trigger()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.registrar_cambio_inventario_trigger() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;
