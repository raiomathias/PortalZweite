-- Claves radiales de cargos (oficialidad y directorio).
-- Un voluntario votado como oficial usa por radio la clave del cargo (ej. Capitán 42, Teniente 4° 204) y conserva
-- su clave de voluntario. Los partes guardan la clave del cargo (mando de compañía, conductor); las estadísticas y
-- los PDF la suman a la persona que tenía el cargo en la fecha del parte.
--
--   pd_cargos                  cargo (clave radial, nombre, orden)
--   pd_cargo_asignaciones      persona en el cargo, con período desde/hasta (hasta vacío = vigente); sin solapes por cargo
--   _pd_clave_persona          clave del cargo + fecha → clave de voluntario (o la misma clave si no es de un cargo)
--   pd_cargos                  lectura (cualquier sesión): cargos y asignaciones
--   pd_admin_cargo_guardar / pd_admin_cargo_eliminar / pd_admin_asignacion_guardar / pd_admin_asignacion_eliminar
--                              solo Administrador de sistema, con auditoría
--   pd_admin_stats_datos       agrega 'cargos': [[cargo, usuario, desde, hasta]]
--   pd_payload_pdf             el conductor de un cargo sale con el nombre de quien lo tenía en esa fecha

create table if not exists public.pd_cargos (
  clave text primary key check (btrim(clave) <> ''),
  nombre text not null check (btrim(nombre) <> ''),
  orden int not null default 0,
  creado_en timestamptz not null default now()
);
create table if not exists public.pd_cargo_asignaciones (
  id bigserial primary key,
  cargo text not null references public.pd_cargos(clave) on update cascade on delete cascade,
  usuario text not null references public.usuarios(usuario) on update cascade on delete cascade,
  desde date not null,
  hasta date,
  creado_por text,
  creado_en timestamptz not null default now(),
  check (hasta is null or hasta >= desde)
);
create index if not exists pd_cargo_asignaciones_cargo on public.pd_cargo_asignaciones(cargo, desde);
alter table public.pd_cargos enable row level security;
alter table public.pd_cargo_asignaciones enable row level security;

CREATE OR REPLACE FUNCTION public._pd_clave_persona(p_clave text, p_fecha date)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select a.usuario from pd_cargo_asignaciones a
                    where a.cargo = p_clave and a.desde <= coalesce(p_fecha, current_date)
                      and (a.hasta is null or a.hasta >= coalesce(p_fecha, current_date))
                    order by a.desde desc limit 1), p_clave)
$function$;

CREATE OR REPLACE FUNCTION public.pd_cargos(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM _pd_actor(p_token);
  RETURN jsonb_build_object(
    'cargos', COALESCE((SELECT jsonb_agg(jsonb_build_object('clave', c.clave, 'nombre', c.nombre, 'orden', c.orden) ORDER BY c.orden, c.clave) FROM pd_cargos c), '[]'::jsonb),
    'asignaciones', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'cargo', a.cargo, 'usuario', a.usuario, 'nombre', u.nombre_persona, 'desde', a.desde, 'hasta', a.hasta) ORDER BY a.cargo, a.desde DESC)
                              FROM pd_cargo_asignaciones a LEFT JOIN usuarios u ON u.usuario = a.usuario), '[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public._pd_exigir_admin_sistema(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb;
BEGIN
  v_s := _validar_sesion(p_token);
  IF v_s->>'permisos' IS DISTINCT FROM 'Administrador de sistema' THEN RAISE EXCEPTION 'Solo el Administrador de sistema'; END IF;
  RETURN v_s;
END $function$;

-- Auxiliares internas: no se llaman desde el navegador.
revoke execute on function public._pd_clave_persona(text, date) from public, anon, authenticated;
revoke execute on function public._pd_exigir_admin_sistema(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pd_admin_cargo_guardar(p_token uuid, p_clave_original text, p_clave text, p_nombre text, p_orden integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb; v_antes jsonb; v_clave text := btrim(coalesce(p_clave, '')); v_nombre text := btrim(coalesce(p_nombre, ''));
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  IF v_clave = '' THEN RAISE EXCEPTION 'Escribe la clave radial del cargo'; END IF;
  IF v_nombre = '' THEN RAISE EXCEPTION 'Escribe el nombre del cargo'; END IF;
  IF EXISTS (SELECT 1 FROM usuarios WHERE usuario = v_clave) THEN
    RAISE EXCEPTION 'La clave % ya es la clave de voluntario de %', v_clave, (SELECT nombre_persona FROM usuarios WHERE usuario = v_clave);
  END IF;
  IF nullif(btrim(coalesce(p_clave_original, '')), '') IS NULL THEN
    IF EXISTS (SELECT 1 FROM pd_cargos WHERE clave = v_clave) THEN RAISE EXCEPTION 'Ya existe un cargo con la clave %', v_clave; END IF;
    INSERT INTO pd_cargos(clave, nombre, orden) VALUES (v_clave, v_nombre, coalesce(p_orden, 0));
  ELSE
    SELECT to_jsonb(c) INTO v_antes FROM pd_cargos c WHERE clave = p_clave_original;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'No existe el cargo %', p_clave_original; END IF;
    IF v_clave <> p_clave_original AND EXISTS (SELECT 1 FROM pd_cargos WHERE clave = v_clave) THEN RAISE EXCEPTION 'Ya existe un cargo con la clave %', v_clave; END IF;
    UPDATE pd_cargos SET clave = v_clave, nombre = v_nombre, orden = coalesce(p_orden, orden) WHERE clave = p_clave_original;
  END IF;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', CASE WHEN v_antes IS NULL THEN 'crear_cargo' ELSE 'editar_cargo' END, v_clave, v_s->>'usuario', v_s->>'nombre', v_antes,
          jsonb_build_object('clave', v_clave, 'nombre', v_nombre, 'orden', p_orden));
  RETURN jsonb_build_object('ok', true, 'clave', v_clave);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_cargo_eliminar(p_token uuid, p_clave text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb; v_antes jsonb;
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  SELECT to_jsonb(c) || jsonb_build_object('asignaciones', COALESCE((SELECT jsonb_agg(to_jsonb(a)) FROM pd_cargo_asignaciones a WHERE a.cargo = c.clave), '[]'::jsonb))
    INTO v_antes FROM pd_cargos c WHERE clave = p_clave;
  IF v_antes IS NULL THEN RAISE EXCEPTION 'No existe el cargo %', p_clave; END IF;
  DELETE FROM pd_cargos WHERE clave = p_clave;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', 'eliminar_cargo', p_clave, v_s->>'usuario', v_s->>'nombre', v_antes, NULL);
  RETURN jsonb_build_object('ok', true);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_asignacion_guardar(p_token uuid, p_id bigint, p_cargo text, p_usuario text, p_desde date, p_hasta date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb; v_antes jsonb; v_id bigint; v_choque record;
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  IF NOT EXISTS (SELECT 1 FROM pd_cargos WHERE clave = p_cargo) THEN RAISE EXCEPTION 'No existe el cargo %', p_cargo; END IF;
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE usuario = p_usuario) THEN RAISE EXCEPTION 'No existe la persona %', p_usuario; END IF;
  IF p_desde IS NULL THEN RAISE EXCEPTION 'Indica desde qué fecha tiene el cargo'; END IF;
  IF p_hasta IS NOT NULL AND p_hasta < p_desde THEN RAISE EXCEPTION 'La fecha «hasta» no puede ser anterior a «desde»'; END IF;
  -- Titular nuevo y vigente: el período abierto anterior del cargo termina el día antes.
  IF p_id IS NULL AND p_hasta IS NULL THEN
    WITH c AS (
      UPDATE pd_cargo_asignaciones SET hasta = p_desde - 1 WHERE cargo = p_cargo AND hasta IS NULL AND desde < p_desde RETURNING *
    )
    INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
    SELECT now(), 'cargo', 'editar_asignacion', p_cargo, v_s->>'usuario', v_s->>'nombre', to_jsonb(c) || jsonb_build_object('hasta', NULL), to_jsonb(c) FROM c;
  END IF;
  SELECT a.desde, a.hasta, u.nombre_persona INTO v_choque FROM pd_cargo_asignaciones a LEFT JOIN usuarios u ON u.usuario = a.usuario
   WHERE a.cargo = p_cargo AND a.id IS DISTINCT FROM p_id
     AND daterange(a.desde, a.hasta, '[]') && daterange(p_desde, p_hasta, '[]') LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Ese período se cruza con el de % (%)', v_choque.nombre_persona,
      'desde ' || to_char(v_choque.desde, 'DD-MM-YYYY') || coalesce(' hasta ' || to_char(v_choque.hasta, 'DD-MM-YYYY'), ', vigente');
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO pd_cargo_asignaciones(cargo, usuario, desde, hasta, creado_por) VALUES (p_cargo, p_usuario, p_desde, p_hasta, v_s->>'usuario') RETURNING id INTO v_id;
  ELSE
    SELECT to_jsonb(a) INTO v_antes FROM pd_cargo_asignaciones a WHERE id = p_id;
    IF v_antes IS NULL THEN RAISE EXCEPTION 'La asignación ya no existe'; END IF;
    UPDATE pd_cargo_asignaciones SET cargo = p_cargo, usuario = p_usuario, desde = p_desde, hasta = p_hasta WHERE id = p_id;
    v_id := p_id;
  END IF;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', CASE WHEN p_id IS NULL THEN 'asignar_cargo' ELSE 'editar_asignacion' END, p_cargo, v_s->>'usuario', v_s->>'nombre', v_antes,
          jsonb_build_object('cargo', p_cargo, 'usuario', p_usuario, 'desde', p_desde, 'hasta', p_hasta));
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_asignacion_eliminar(p_token uuid, p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb; v_antes jsonb;
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  SELECT to_jsonb(a) INTO v_antes FROM pd_cargo_asignaciones a WHERE id = p_id;
  IF v_antes IS NULL THEN RAISE EXCEPTION 'La asignación ya no existe'; END IF;
  DELETE FROM pd_cargo_asignaciones WHERE id = p_id;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', 'quitar_asignacion', v_antes->>'cargo', v_s->>'usuario', v_s->>'nombre', v_antes, NULL);
  RETURN jsonb_build_object('ok', true);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_stats_datos(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v jsonb;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'estadisticas');
  SELECT jsonb_build_object(
    'partes', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'c', p.codigo, 'f', p.fecha_inicio, 'hi', to_char(p.hora_inicio,'HH24:MI'),
        'ht', to_char(p.hora_termino,'HH24:MI'), 't', p.tipo_acto, 'd', p.direccion,
        'm', COALESCE(to_jsonb(p.material_mayor), '[]'::jsonb), 'p', p.es_prueba, 'x', (p.legacy->>'origen') = 'excel_2026',
        'r', p.reportado_por,
        'u', COALESCE((SELECT jsonb_agg(jsonb_build_array(un.unidad, un.conductor) ORDER BY un.id) FROM public.partes_unidades un WHERE un.parte_id = p.id), '[]'::jsonb),
        'a', COALESCE((SELECT jsonb_agg(jsonb_build_array(s.clave, s.categoria, s.cuartel)) FROM public.partes_asistencia s WHERE s.parte_id = p.id), '[]'::jsonb)
      ) ORDER BY p.fecha_inicio, p.id) FROM public.partes_emergencia p), '[]'::jsonb),
    'guardias', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', g.id, 'f', g.fecha, 't', g.tipo, 'x', g.creado_por = 'Importación Excel',
        'cp', g.creado_por,
        'i', COALESCE((SELECT jsonb_agg(jsonb_build_array(i.clave, COALESCE(i.de_turno,false), COALESCE(i.observacion,''), COALESCE(i.es_jefe,false), COALESCE(i.es_conductor,false))) FROM public.guardias_integrantes i WHERE i.guardia_id = g.id), '[]'::jsonb)
      ) ORDER BY g.fecha, g.tipo) FROM public.guardias g), '[]'::jsonb),
    'cargos', COALESCE((SELECT jsonb_agg(jsonb_build_array(a.cargo, a.usuario, a.desde, a.hasta) ORDER BY a.cargo, a.desde) FROM public.pd_cargo_asignaciones a), '[]'::jsonb),
    'personas', COALESCE((SELECT jsonb_agg(jsonb_build_array(u.usuario, u.nombre_persona, u.categoria, COALESCE(u.lista,false), u.permisos, COALESCE(u.conductor_rentado,false)) ORDER BY u.nombre_persona) FROM public.usuarios u), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $function$;

CREATE OR REPLACE FUNCTION public.pd_payload_pdf(p_token uuid, p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  p partes_emergencia%rowtype;
  x partes_unidades%rowtype;
  v_u jsonb := '{}'::jsonb;
  k text;
begin
  perform _pd_actor(p_token);
  select * into p from partes_emergencia where id = p_id;
  if not found then raise exception 'Parte no encontrado'; end if;

  -- Por carro: conductorB2 / kmRegresoB2 / materialMenorB2 (y HX2, H2)
  for x in select * from partes_unidades where parte_id = p.id order by id loop
    k := replace(x.unidad, '-', '');
    v_u := v_u || jsonb_build_object(
      'conductor'    || k, coalesce(_pd_persona_nombre(_pd_clave_persona(x.conductor, p.fecha_inicio)) || ' ' || x.conductor, x.conductor, ''),
      'kmRegreso'    || k, coalesce(x.km_regreso, ''),
      'materialMenor'|| k, coalesce(x.material_menor, ''));
  end loop;

  return v_u || jsonb_build_object(
    -- datos que el Apps Script usa fuera del payload
    'todasLasClaves', (select coalesce(jsonb_agg(u.usuario order by u.usuario), '[]'::jsonb) from usuarios u where u.usuario is not null),
    'nombresPorClave', (select coalesce(jsonb_object_agg(u.usuario, u.nombre_persona), '{}'::jsonb) from usuarios u where u.usuario is not null),
    'idParte', p.codigo,
    'filaReporte', p.id,
    'sesion', jsonb_build_object('clave', p.reportado_por, 'nombre', p.reportado_por_nombre, 'rol', ''),
    -- payload del parte
    'fechaInicio', to_char(p.fecha_inicio, 'YYYY-MM-DD'),
    'horaInicio', left(p.hora_inicio::text, 5),
    'horaTermino', left(p.hora_termino::text, 5),
    'horaCierreParte', left(p.hora_cierre::text, 5),
    'mandoCBPM', coalesce(p.mando_cbpm, ''),
    'mandoCompania', coalesce(p.mando_compania, ''),
    'maquinas', coalesce(p.maquinas_concurrentes, ''),
    'tipoActo', coalesce(p.tipo_acto, ''),
    'direccion', coalesce(p.direccion, ''),
    'ciudad', coalesce(p.ciudad, ''),
    'propietarioRut', coalesce(p.propietario_rut, ''),
    'encargadoRut', coalesce(p.encargado_rut, ''),
    'contacto', coalesce(p.contacto, ''),
    'observacionesAntecedentes', coalesce(p.observaciones_antecedentes, ''),
    'observacionesMaterialMayor', coalesce(p.observaciones_material_mayor, ''),
    'materialMayor', coalesce(array_to_string(p.material_mayor, ', '), ''),
    'bombaInterna', coalesce(array_to_string(p.bomba_interna, ', '), ''),
    'honorarios',   (select coalesce(string_agg(s.nombre || ' ' || s.clave, ', ' order by s.nombre), '') from partes_asistencia s where s.parte_id = p.id and s.categoria = 'honorarios'),
    'activos',      (select coalesce(string_agg(s.nombre || ' ' || s.clave, ', ' order by s.nombre), '') from partes_asistencia s where s.parte_id = p.id and s.categoria = 'activos'),
    'confederados', (select coalesce(string_agg(s.nombre || ' ' || s.clave, ', ' order by s.nombre), '') from partes_asistencia s where s.parte_id = p.id and s.categoria = 'confederados'),
    'aspirantes',   (select coalesce(string_agg(s.nombre || ' ' || s.clave, ', ' order by s.nombre), '') from partes_asistencia s where s.parte_id = p.id and s.categoria = 'aspirantes'),
    -- lista exacta de claves presentes (para marcar con X las casillas del PDF generado en el navegador)
    'asistenciaClaves', (select coalesce(jsonb_agg(distinct s.clave), '[]'::jsonb) from partes_asistencia s where s.parte_id = p.id),
    -- claves que solo cubrieron cuartel (el PDF las marca con O en vez de X)
    'asistenciaCuartel', (select coalesce(jsonb_agg(distinct s.clave), '[]'::jsonb) from partes_asistencia s where s.parte_id = p.id and s.cuartel
                            and not exists (select 1 from partes_asistencia o where o.parte_id = p.id and o.clave = s.clave and not o.cuartel))
  );
end $function$;
