-- PortalZweite · Dar de baja y reactivar a una persona.
-- De baja: no puede ingresar ni recibir invitaciones y sale de las listas, pero conserva todo su historial. Se puede reactivar.
-- Los bloqueos son disparadores en `sesiones`, `invitaciones` y `usuarios`: cubren el ingreso, la activación y cualquier función futura.
-- Requiere: seguridad_usuarios.sql, invitaciones.sql, conductor_rentado.sql, contrasenas_solo_214.sql, roles_preselecciones.sql.

ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS baja_en timestamptz,
  ADD COLUMN IF NOT EXISTS baja_previo jsonb; -- cómo estaban «lista» y «conductor_rentado», para reponerlos al reactivar
COMMENT ON COLUMN public.usuarios.baja_en IS 'Fecha en que se dio de baja. Con valor: no ingresa ni aparece en las listas.';

CREATE OR REPLACE FUNCTION public._pd_bloquear_baja()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM usuarios WHERE usuario = NEW.usuario AND baja_en IS NOT NULL) THEN
    RAISE EXCEPTION 'La cuenta % está dada de baja. Solo quien administra el portal puede reactivarla.', NEW.usuario;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public._pd_bloquear_baja() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS pd_baja_sesiones ON public.sesiones;
CREATE TRIGGER pd_baja_sesiones BEFORE INSERT ON public.sesiones FOR EACH ROW EXECUTE FUNCTION public._pd_bloquear_baja();
DROP TRIGGER IF EXISTS pd_baja_invitaciones ON public.invitaciones;
CREATE TRIGGER pd_baja_invitaciones BEFORE INSERT ON public.invitaciones FOR EACH ROW EXECUTE FUNCTION public._pd_bloquear_baja();

-- Mientras dure la baja, ninguna edición la devuelve a las listas.
CREATE OR REPLACE FUNCTION public._pd_baja_sin_listas()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  NEW.lista := false; NEW.conductor_rentado := false;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public._pd_baja_sin_listas() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS pd_baja_sin_listas ON public.usuarios;
CREATE TRIGGER pd_baja_sin_listas BEFORE UPDATE ON public.usuarios FOR EACH ROW WHEN (NEW.baja_en IS NOT NULL) EXECUTE FUNCTION public._pd_baja_sin_listas();

CREATE OR REPLACE FUNCTION public.pd_admin_baja(p_token uuid, p_usuario text, p_baja boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_s jsonb; u usuarios%rowtype; v_cargo text; v_turnos int := 0; v_hoy date := _pd_hoy();
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN RAISE EXCEPTION 'Solo el Administrador de sistema puede dar de baja o reactivar'; END IF;
  IF p_baja IS NULL THEN RAISE EXCEPTION 'Indica si se da de baja o se reactiva'; END IF;
  SELECT * INTO u FROM usuarios WHERE usuario = p_usuario FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado: %', p_usuario; END IF;

  IF p_baja THEN
    IF p_usuario = v_s->>'usuario' THEN RAISE EXCEPTION 'No puedes darte de baja a ti'; END IF;
    IF u.baja_en IS NOT NULL THEN RAISE EXCEPTION '% ya está de baja', u.nombre_persona; END IF;
    SELECT c.nombre || ' (' || c.clave || ')' INTO v_cargo
      FROM pd_cargo_asignaciones a JOIN pd_cargos c ON c.clave = a.cargo
     WHERE a.usuario = p_usuario
       AND (a.hasta IS NULL OR CASE WHEN a.hasta_hora IS NULL THEN a.hasta >= v_hoy
                                    ELSE a.hasta + a.hasta_hora > (now() AT TIME ZONE 'America/Santiago') END)
     ORDER BY a.desde LIMIT 1;
    IF v_cargo IS NOT NULL THEN RAISE EXCEPTION 'Tiene el cargo %. Cambia primero a su titular en Personal › Cargos.', v_cargo; END IF;

    UPDATE usuarios SET baja_en = now(), baja_previo = jsonb_build_object('lista', lista, 'conductor_rentado', conductor_rentado) WHERE usuario = p_usuario;
    DELETE FROM sesiones WHERE usuario = p_usuario;
    DELETE FROM invitaciones WHERE usuario = p_usuario AND usado_en IS NULL;
    SELECT (SELECT count(*) FROM turnos_semanales t WHERE t.hasta >= v_hoy AND (p_usuario = ANY (t.integrantes) OR p_usuario IN (t.oficial, t.responsable, t.refuerzo_viernes, t.refuerzo_sabado)))
         + (SELECT count(*) FROM turnos_dia d WHERE d.fecha >= v_hoy AND (p_usuario = ANY (d.integrantes) OR p_usuario IN (d.conductor, d.a_cargo))) INTO v_turnos;
  ELSE
    IF u.baja_en IS NULL THEN RAISE EXCEPTION '% no está de baja', u.nombre_persona; END IF;
    UPDATE usuarios SET baja_en = NULL, baja_previo = NULL,
           lista = coalesce((u.baja_previo->>'lista')::boolean, true), conductor_rentado = coalesce((u.baja_previo->>'conductor_rentado')::boolean, false)
     WHERE usuario = p_usuario;
  END IF;

  INSERT INTO auditoria_pd (entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES ('usuario', CASE WHEN p_baja THEN 'dar_baja' ELSE 'reactivar' END, p_usuario, v_s->>'usuario', v_s->>'nombre',
          jsonb_build_object('de_baja', NOT p_baja), jsonb_build_object('de_baja', p_baja, 'persona', u.nombre_persona));
  RETURN jsonb_build_object('ok', true, 'usuario', p_usuario, 'de_baja', p_baja, 'turnos', v_turnos);
END $$;
REVOKE ALL ON FUNCTION public.pd_admin_baja(uuid, text, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.pd_admin_baja(uuid, text, boolean) TO anon, authenticated;

-- Las preselecciones que siguen abiertas dejan de sumarla desde la baja; las actividades anteriores no cambian.
CREATE OR REPLACE FUNCTION public._pd_preseleccionados(p_inicio timestamp without time zone, p_fin timestamp without time zone)
RETURNS TABLE(clave text, preseleccion_id bigint, motivo text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT DISTINCT ON (pp.clave) pp.clave, ps.id, ps.motivo
    FROM pd_preseleccion_tramos t
    JOIN pd_preselecciones ps ON ps.id = t.preseleccion_id
    JOIN pd_preseleccion_personas pp ON pp.preseleccion_id = ps.id
   WHERE t.inicio <= p_fin AND t.fin >= p_inicio
     AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.usuario = pp.clave AND (u.baja_en AT TIME ZONE 'America/Santiago') <= p_inicio)
   ORDER BY pp.clave, ps.id
$$;

-- Igual que en contrasenas_solo_214.sql (las contraseñas solo llegan al usuario 214), más `baja_en`.
CREATE OR REPLACE FUNCTION public.listar_usuarios(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sesion jsonb; v_puede_ver_pass boolean;
BEGIN
  v_sesion := _validar_sesion(p_token);
  IF NOT _tiene_permiso(v_sesion->>'permisos', 'acceso_panel_usuarios') THEN RAISE EXCEPTION 'No tienes acceso al panel de usuarios'; END IF;
  v_puede_ver_pass := v_sesion->>'usuario' = '214' AND _tiene_permiso(v_sesion->>'permisos', 'puede_ver_contrasenas');
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'usuario', usuario, 'nombre', nombre_persona, 'nombre_persona', nombre_persona, 'permisos', permisos,
      'contrasena', CASE WHEN v_puede_ver_pass THEN contrasena ELSE NULL END,
      'es_encargado', es_encargado, 'es_conductor', es_conductor, 'conductor_rentado', conductor_rentado,
      'lista', lista, 'categoria', categoria, 'foto_url', foto_url, 'baja_en', baja_en) ORDER BY nombre_persona, usuario), '[]'::jsonb)
    FROM usuarios);
END $$;
