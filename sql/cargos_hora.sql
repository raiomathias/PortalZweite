-- Cargos con hora: un titular puede asumir a mitad del día (ej. 31-12-2026 a las 15:00). Requiere oficial_por_cargo.sql.
--
--   desde_hora   hora de Chile en que asume (00:00 si no se indica)
--   hasta_hora   hora en que termina el día «hasta» (null = ese día completo)
--   El titular saliente y el entrante pueden compartir la fecha: manda la hora. La versión anterior del portal, que no
--   conoce la hora, sigue funcionando: ese día muestra al titular nuevo.
--   _pd_clave_persona(clave, fecha, hora)   titular a esa hora; sin hora, el último de ese día; sin fecha, el de ahora

alter table public.pd_cargo_asignaciones add column if not exists desde_hora time not null default '00:00';
alter table public.pd_cargo_asignaciones add column if not exists hasta_hora time;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pd_cargo_asignaciones_horas_check') then
    alter table public.pd_cargo_asignaciones add constraint pd_cargo_asignaciones_horas_check
      check ((hasta is not null or hasta_hora is null) and (hasta is null or hasta_hora is null or hasta + hasta_hora > desde + desde_hora));
  end if;
end $$;

-- Período como rango de horas locales de Chile: incluye el inicio y no el término.
CREATE OR REPLACE FUNCTION public._pd_cargo_rango(p_desde date, p_desde_hora time, p_hasta date, p_hasta_hora time)
 RETURNS tsrange
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select tsrange(p_desde + coalesce(p_desde_hora, time '00:00'),
                 case when p_hasta is null then null when p_hasta_hora is null then (p_hasta + 1)::timestamp else p_hasta + p_hasta_hora end, '[)')
$function$;

CREATE OR REPLACE FUNCTION public._pd_ahora_chile()
 RETURNS timestamp
 LANGUAGE sql
 STABLE
AS $function$ select now() at time zone 'America/Santiago' $function$;

CREATE OR REPLACE FUNCTION public._pd_clave_persona(p_clave text, p_fecha date, p_hora time)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select a.usuario from pd_cargo_asignaciones a
                    where a.cargo = p_clave
                      and case when p_fecha is null then _pd_cargo_rango(a.desde, a.desde_hora, a.hasta, a.hasta_hora) @> _pd_ahora_chile()
                               when p_hora is null then a.desde <= p_fecha and (a.hasta is null or a.hasta >= p_fecha)
                               else _pd_cargo_rango(a.desde, a.desde_hora, a.hasta, a.hasta_hora) @> (p_fecha + p_hora) end
                    order by a.desde desc, a.desde_hora desc limit 1), p_clave)
$function$;

CREATE OR REPLACE FUNCTION public._pd_clave_persona(p_clave text, p_fecha date)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select public._pd_clave_persona(p_clave, p_fecha, null::time) $function$;
revoke execute on function public._pd_clave_persona(text, date, time) from public, anon, authenticated;
revoke execute on function public._pd_clave_persona(text, date) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public._pd_es_oficial(p_usuario text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM pd_cargo_asignaciones a JOIN pd_cargos c ON c.clave = a.cargo
    WHERE a.usuario = p_usuario AND c.categoria = 'operativo'
      AND _pd_cargo_rango(a.desde, a.desde_hora, a.hasta, a.hasta_hora) @> _pd_ahora_chile())
$function$;
revoke execute on function public._pd_es_oficial(text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pd_cargos(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM _pd_actor(p_token);
  RETURN jsonb_build_object(
    'cargos', COALESCE((SELECT jsonb_agg(jsonb_build_object('clave', c.clave, 'nombre', c.nombre, 'orden', c.orden, 'categoria', c.categoria) ORDER BY c.orden, c.clave) FROM pd_cargos c), '[]'::jsonb),
    'asignaciones', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'cargo', a.cargo, 'usuario', a.usuario, 'nombre', u.nombre_persona, 'desde', a.desde, 'hasta', a.hasta,
                              'desde_hora', to_char(a.desde_hora, 'HH24:MI'), 'hasta_hora', to_char(a.hasta_hora, 'HH24:MI')) ORDER BY a.cargo, a.desde DESC, a.desde_hora DESC)
                              FROM pd_cargo_asignaciones a LEFT JOIN usuarios u ON u.usuario = a.usuario), '[]'::jsonb));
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
    'cargos', COALESCE((SELECT jsonb_agg(jsonb_build_array(a.cargo, a.usuario, a.desde, a.hasta, to_char(a.desde_hora, 'HH24:MI'), to_char(a.hasta_hora, 'HH24:MI')) ORDER BY a.cargo, a.desde, a.desde_hora) FROM public.pd_cargo_asignaciones a), '[]'::jsonb),
    'personas', COALESCE((SELECT jsonb_agg(jsonb_build_array(u.usuario, u.nombre_persona, u.categoria, COALESCE(u.lista,false), _pd_permiso_de(u.usuario), COALESCE(u.conductor_rentado,false)) ORDER BY u.nombre_persona) FROM public.usuarios u), '[]'::jsonb)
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
      'conductor'    || k, coalesce(_pd_persona_nombre(_pd_clave_persona(x.conductor, p.fecha_inicio, p.hora_inicio)) || ' ' || x.conductor, x.conductor, ''),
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

-- Horas nulas: si la fecha no cambia se conserva la hora guardada (así la versión anterior del portal no la borra).
drop function if exists public.pd_admin_asignacion_guardar(uuid, bigint, text, text, date, date, boolean);
CREATE OR REPLACE FUNCTION public.pd_admin_asignacion_guardar(p_token uuid, p_id bigint, p_cargo text, p_usuario text, p_desde date, p_hasta date, p_rol_oficial boolean DEFAULT NULL::boolean, p_desde_hora text DEFAULT NULL::text, p_hasta_hora text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- p_desde_hora / p_hasta_hora: 'HH:MI'; '' = sin hora (día completo); null = no se indica.
DECLARE v_s jsonb; v_antes jsonb; v_id bigint; v_choque record; v_prev pd_cargo_asignaciones; v_dh time; v_hh time; v_r tsrange;
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  IF NOT EXISTS (SELECT 1 FROM pd_cargos WHERE clave = p_cargo) THEN RAISE EXCEPTION 'No existe el cargo %', p_cargo; END IF;
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE usuario = p_usuario) THEN RAISE EXCEPTION 'No existe la persona %', p_usuario; END IF;
  IF p_desde IS NULL THEN RAISE EXCEPTION 'Indica desde qué fecha tiene el cargo'; END IF;
  IF p_id IS NOT NULL THEN
    SELECT * INTO v_prev FROM pd_cargo_asignaciones WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'La asignación ya no existe'; END IF;
    v_antes := to_jsonb(v_prev);
  END IF;
  v_dh := coalesce(CASE WHEN p_desde_hora IS NULL AND v_prev.desde = p_desde THEN v_prev.desde_hora ELSE nullif(p_desde_hora, '')::time END, time '00:00');
  v_hh := CASE WHEN p_hasta IS NULL THEN NULL WHEN p_hasta_hora IS NULL AND v_prev.hasta = p_hasta THEN v_prev.hasta_hora ELSE nullif(p_hasta_hora, '')::time END;
  IF p_hasta IS NOT NULL AND (p_hasta < p_desde OR (v_hh IS NOT NULL AND p_hasta + v_hh <= p_desde + v_dh)) THEN RAISE EXCEPTION 'El término debe ser posterior al inicio'; END IF;
  v_r := _pd_cargo_rango(p_desde, v_dh, p_hasta, v_hh);
  -- Titular nuevo y vigente: el período abierto anterior del cargo termina justo cuando asume el nuevo.
  IF p_id IS NULL AND p_hasta IS NULL THEN
    WITH c AS (
      UPDATE pd_cargo_asignaciones SET hasta = CASE WHEN v_dh = time '00:00' THEN p_desde - 1 ELSE p_desde END, hasta_hora = nullif(v_dh, time '00:00')
       WHERE cargo = p_cargo AND hasta IS NULL AND desde + desde_hora < p_desde + v_dh RETURNING *
    )
    INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
    SELECT now(), 'cargo', 'editar_asignacion', p_cargo, v_s->>'usuario', v_s->>'nombre', to_jsonb(c) || jsonb_build_object('hasta', NULL, 'hasta_hora', NULL), to_jsonb(c) FROM c;
  END IF;
  SELECT a.desde, a.hasta, a.desde_hora, a.hasta_hora, u.nombre_persona INTO v_choque FROM pd_cargo_asignaciones a LEFT JOIN usuarios u ON u.usuario = a.usuario
   WHERE a.cargo = p_cargo AND a.id IS DISTINCT FROM p_id
     AND _pd_cargo_rango(a.desde, a.desde_hora, a.hasta, a.hasta_hora) && v_r LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Ese período se cruza con el de % (%)', v_choque.nombre_persona,
      'desde ' || to_char(v_choque.desde + v_choque.desde_hora, 'DD-MM-YYYY HH24:MI') || coalesce(' hasta ' || to_char(v_choque.hasta, 'DD-MM-YYYY') || coalesce(to_char(v_choque.hasta_hora, ' HH24:MI'), ''), ', vigente');
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO pd_cargo_asignaciones(cargo, usuario, desde, hasta, creado_por, desde_hora, hasta_hora) VALUES (p_cargo, p_usuario, p_desde, p_hasta, v_s->>'usuario', v_dh, v_hh) RETURNING id INTO v_id;
  ELSE
    UPDATE pd_cargo_asignaciones SET cargo = p_cargo, usuario = p_usuario, desde = p_desde, hasta = p_hasta, desde_hora = v_dh, hasta_hora = v_hh WHERE id = p_id;
    v_id := p_id;
  END IF;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', CASE WHEN p_id IS NULL THEN 'asignar_cargo' ELSE 'editar_asignacion' END, p_cargo, v_s->>'usuario', v_s->>'nombre', v_antes,
          jsonb_build_object('cargo', p_cargo, 'usuario', p_usuario, 'desde', p_desde, 'hasta', p_hasta, 'desde_hora', v_dh, 'hasta_hora', v_hh));
  PERFORM _pd_oficial_al_cargo(v_s);
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END $function$;

-- El período puede empezar hoy a una hora que ya pasó (el cambio se registra después de la ceremonia) o en el futuro.
drop function if exists public.pd_admin_periodo_guardar(uuid, date, date, jsonb);
CREATE OR REPLACE FUNCTION public.pd_admin_periodo_guardar(p_token uuid, p_desde date, p_hasta date, p_titulares jsonb, p_desde_hora text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_s jsonb; v_hoy date := _pd_hoy_chile(); v_cargos text[]; v_antes jsonb; v_despues jsonb; v_malo text;
  v_dh time := coalesce(nullif(p_desde_hora, '')::time, time '00:00'); v_ini timestamp; v_corte timestamp;
BEGIN
  v_s := _pd_exigir_admin_sistema(p_token);
  IF p_desde IS NULL OR p_desde < v_hoy THEN RAISE EXCEPTION 'El período debe empezar hoy o después'; END IF;
  IF p_desde = v_hoy AND v_dh = time '00:00' THEN RAISE EXCEPTION 'Para un cambio de hoy, indica la hora'; END IF;
  v_ini := p_desde + v_dh; v_corte := least(v_ini, _pd_ahora_chile());
  IF p_hasta IS NOT NULL AND p_hasta < p_desde THEN RAISE EXCEPTION 'La fecha «hasta» no puede ser anterior a «desde»'; END IF;
  IF jsonb_typeof(p_titulares) IS DISTINCT FROM 'array' OR jsonb_array_length(p_titulares) = 0 THEN RAISE EXCEPTION 'Define al menos un cargo'; END IF;
  SELECT array_agg(t->>'cargo') INTO v_cargos FROM jsonb_array_elements(p_titulares) t;
  IF cardinality(v_cargos) <> (SELECT count(DISTINCT x) FROM unnest(v_cargos) x) THEN RAISE EXCEPTION 'Hay un cargo repetido o sin clave'; END IF;
  SELECT x INTO v_malo FROM unnest(v_cargos) x WHERE NOT EXISTS (SELECT 1 FROM pd_cargos c WHERE c.clave = x) LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'No existe el cargo %', v_malo; END IF;
  SELECT t->>'usuario' INTO v_malo FROM jsonb_array_elements(p_titulares) t
   WHERE t->>'usuario' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.usuario = t->>'usuario') LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'No existe la persona %', v_malo; END IF;

  LOCK TABLE pd_cargo_asignaciones IN SHARE ROW EXCLUSIVE MODE;
  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.cargo, a.desde), '[]'::jsonb) INTO v_antes
    FROM pd_cargo_asignaciones a WHERE a.cargo = ANY (v_cargos) AND (a.hasta IS NULL OR a.hasta >= v_hoy);

  PERFORM _pd_oficial_al_cargo(v_s);
  -- Se reemplaza lo preparado antes (y lo que haya partido hoy después de la hora indicada).
  DELETE FROM pd_cargo_asignaciones WHERE cargo = ANY (v_cargos) AND desde + desde_hora >= v_corte;
  -- Los titulares de hoy siguen hasta el momento del cambio.
  UPDATE pd_cargo_asignaciones SET hasta = CASE WHEN v_dh = time '00:00' THEN p_desde - 1 ELSE p_desde END, hasta_hora = nullif(v_dh, time '00:00')
   WHERE cargo = ANY (v_cargos) AND coalesce(upper(_pd_cargo_rango(desde, desde_hora, hasta, hasta_hora)), 'infinity') >= v_corte;
  INSERT INTO pd_cargo_asignaciones(cargo, usuario, desde, hasta, creado_por, desde_hora)
  SELECT c.clave, t->>'usuario', p_desde, p_hasta, v_s->>'usuario', v_dh
    FROM jsonb_array_elements(p_titulares) t JOIN pd_cargos c ON c.clave = t->>'cargo' WHERE t->>'usuario' IS NOT NULL;

  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.cargo, a.desde), '[]'::jsonb) INTO v_despues
    FROM pd_cargo_asignaciones a WHERE a.cargo = ANY (v_cargos) AND (a.hasta IS NULL OR a.hasta >= v_hoy);
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'cargo', 'preparar_periodo', to_char(v_ini, CASE WHEN v_dh = time '00:00' THEN 'DD-MM-YYYY' ELSE 'DD-MM-YYYY HH24:MI' END), v_s->>'usuario', v_s->>'nombre',
          jsonb_build_object('asignaciones', v_antes), jsonb_build_object('asignaciones', v_despues));
  RETURN jsonb_build_object('ok', true);
END $function$;

notify pgrst, 'reload schema';
