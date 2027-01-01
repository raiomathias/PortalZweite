-- Hora de ingreso y egreso de cada guardia, para las que empiezan o terminan fuera del horario habitual.
-- null = horario habitual (lo calcula el portal: `src/lib/guardiaHorario.ts`).
-- Incluye las funciones de guardia que no estaban respaldadas en esta carpeta.

alter table public.guardias add column if not exists hora_ingreso time;
alter table public.guardias add column if not exists hora_egreso time;

CREATE OR REPLACE FUNCTION public._pd_guardia_json(p_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'id', g.id, 'uid', g.uid, 'version', g.version, 'fecha', g.fecha, 'tipo', g.tipo,
    'hora_ingreso', to_char(g.hora_ingreso, 'HH24:MI'), 'hora_egreso', to_char(g.hora_egreso, 'HH24:MI'),
    'observaciones', g.observaciones, 'creado_por', g.creado_por, 'modificado_por', g.modificado_por,
    'integrantes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'clave', i.clave, 'nombre', i.nombre, 'es_jefe', i.es_jefe, 'es_conductor', i.es_conductor,
        'pieza', i.pieza, 'cama', i.cama, 'observacion', i.observacion, 'de_turno', i.de_turno)
        order by i.es_jefe desc, i.es_conductor desc, i.nombre)
      from guardias_integrantes i where i.guardia_id = g.id), '[]'::jsonb),
    'emergencias', coalesce((
      select jsonb_agg(jsonb_build_object('parte_id', p.id, 'codigo', p.codigo) order by p.codigo)
      from guardias_emergencias ge join partes_emergencia p on p.id = ge.parte_id
      where ge.guardia_id = g.id), '[]'::jsonb)
  )
  from guardias g where g.id = p_id
$function$;
revoke execute on function public._pd_guardia_json(bigint) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pd_obtener_guardia(p_token uuid, p_fecha date, p_tipo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id bigint;
begin
  perform _pd_actor(p_token);
  select id into v_id from guardias where fecha = p_fecha and tipo = p_tipo;
  if v_id is null then return null; end if;
  return _pd_guardia_json(v_id);
end $function$;

CREATE OR REPLACE FUNCTION public.pd_guardar_guardia(p_token uuid, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a jsonb := _pd_actor(p_token);
  v_fecha date := nullif(p_datos->>'fecha', '')::date;
  v_tipo text := p_datos->>'tipo';
  v_base text := p_datos->>'versionBase';
  g guardias%rowtype;
  v_antes jsonb; x jsonb;
begin
  if v_fecha is null or v_tipo not in ('Diurna', 'Nocturna') then
    raise exception 'Fecha o tipo de guardia inválidos';
  end if;
  if jsonb_array_length(coalesce(p_datos->'integrantes', '[]'::jsonb)) = 0 then
    raise exception 'La guardia necesita al menos un integrante';
  end if;

  perform pg_advisory_xact_lock(hashtext('pd_guardia_' || v_fecha::text || v_tipo));
  select * into g from guardias where fecha = v_fecha and tipo = v_tipo for update;

  if found then
    if v_base is null or v_base <> g.version::text then
      raise exception 'CONFLICTO: la guardia fue modificada por otra persona';
    end if;
    v_antes := _pd_guardia_json(g.id);
    update guardias
       set observaciones = nullif(p_datos->>'observaciones', ''), version = version + 1,
           -- Sin las claves (versión anterior del portal) se conservan las horas guardadas.
           hora_ingreso = case when p_datos ? 'horaIngreso' then nullif(p_datos->>'horaIngreso', '')::time else hora_ingreso end,
           hora_egreso = case when p_datos ? 'horaEgreso' then nullif(p_datos->>'horaEgreso', '')::time else hora_egreso end,
           modificado_por = a->>'nombre', modificado_en = now()
     where id = g.id returning * into g;
    delete from guardias_integrantes where guardia_id = g.id;
    delete from guardias_emergencias where guardia_id = g.id;
  else
    if v_base is not null then
      raise exception 'CONFLICTO: la guardia ya no existe, vuelve a cargar la fecha';
    end if;
    insert into guardias (uid, fecha, tipo, observaciones, hora_ingreso, hora_egreso, creado_por, modificado_por)
    values ('G-' || to_char(v_fecha, 'YYYYMMDD') || '-' || left(v_tipo, 1), v_fecha, v_tipo,
            nullif(p_datos->>'observaciones', ''), nullif(p_datos->>'horaIngreso', '')::time, nullif(p_datos->>'horaEgreso', '')::time, a->>'nombre', a->>'nombre')
    returning * into g;
  end if;

  for x in select value from jsonb_array_elements(p_datos->'integrantes') loop
    insert into guardias_integrantes (guardia_id, clave, nombre, es_jefe, es_conductor, pieza, cama, observacion, de_turno)
    values (g.id, x->>'clave', coalesce(_pd_persona_nombre(x->>'clave'), x->>'clave'),
            coalesce((x->>'esJefe')::boolean, false), coalesce((x->>'esConductor')::boolean, false),
            nullif(x->>'pieza', ''), nullif(x->>'cama', ''), nullif(x->>'observacion', ''),
            coalesce((x->>'deTurno')::boolean, true));
  end loop;

  insert into guardias_emergencias (guardia_id, parte_id)
  select g.id, v::bigint from jsonb_array_elements_text(coalesce(p_datos->'parteIds', '[]'::jsonb)) v
  on conflict do nothing;

  perform _pd_audit('guardia', case when v_antes is null then 'CREAR' else 'EDITAR' end,
                    g.uid, a, v_antes, _pd_guardia_json(g.id));
  return jsonb_build_object('id', g.id, 'uid', g.uid, 'version', g.version);
end $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_editar_guardia(p_token uuid, p_id bigint, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  a jsonb;
  v_fecha date := nullif(p_datos->>'fecha', '')::date;
  v_tipo text := p_datos->>'tipo';
  v_base text := p_datos->>'versionBase';
  g guardias%rowtype;
  v_antes jsonb; x jsonb;
BEGIN
  PERFORM public._pd_exigir_menu(p_token, 'guardias');
  a := _pd_actor(p_token);
  IF v_fecha IS NULL OR v_tipo IS NULL OR v_tipo NOT IN ('Diurna', 'Nocturna') THEN
    RAISE EXCEPTION 'Fecha o tipo de guardia inválidos';
  END IF;
  IF jsonb_array_length(coalesce(p_datos->'integrantes', '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'La guardia necesita al menos un integrante';
  END IF;

  SELECT * INTO g FROM guardias WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'CONFLICTO: la guardia ya no existe, vuelve a cargar los datos'; END IF;
  -- Mismo candado que pd_guardar_guardia, para la posición actual y para la de destino.
  PERFORM pg_advisory_xact_lock(hashtext('pd_guardia_' || g.fecha::text || g.tipo));
  IF (v_fecha, v_tipo) IS DISTINCT FROM (g.fecha, g.tipo) THEN
    PERFORM pg_advisory_xact_lock(hashtext('pd_guardia_' || v_fecha::text || v_tipo));
  END IF;
  SELECT * INTO g FROM guardias WHERE id = p_id FOR UPDATE;
  IF v_base IS NULL OR v_base <> g.version::text THEN
    RAISE EXCEPTION 'CONFLICTO: la guardia fue modificada por otra persona';
  END IF;
  IF EXISTS (SELECT 1 FROM guardias WHERE fecha = v_fecha AND tipo = v_tipo AND id <> p_id) THEN
    RAISE EXCEPTION 'Ya existe una guardia % el %. Ábrela y edítala ahí.', lower(v_tipo), to_char(v_fecha, 'DD-MM-YYYY');
  END IF;

  v_antes := _pd_guardia_json(g.id);
  UPDATE guardias
     SET fecha = v_fecha, tipo = v_tipo,
         uid = 'G-' || to_char(v_fecha, 'YYYYMMDD') || '-' || left(v_tipo, 1),
         observaciones = nullif(p_datos->>'observaciones', ''), version = version + 1,
           -- Sin las claves (versión anterior del portal) se conservan las horas guardadas.
           hora_ingreso = case when p_datos ? 'horaIngreso' then nullif(p_datos->>'horaIngreso', '')::time else hora_ingreso end,
           hora_egreso = case when p_datos ? 'horaEgreso' then nullif(p_datos->>'horaEgreso', '')::time else hora_egreso end,
         modificado_por = a->>'nombre', modificado_en = now()
   WHERE id = g.id RETURNING * INTO g;
  DELETE FROM guardias_integrantes WHERE guardia_id = g.id;
  DELETE FROM guardias_emergencias WHERE guardia_id = g.id;

  FOR x IN SELECT value FROM jsonb_array_elements(p_datos->'integrantes') LOOP
    INSERT INTO guardias_integrantes (guardia_id, clave, nombre, es_jefe, es_conductor, pieza, cama, observacion, de_turno)
    VALUES (g.id, x->>'clave', coalesce(_pd_persona_nombre(x->>'clave'), x->>'clave'),
            coalesce((x->>'esJefe')::boolean, false), coalesce((x->>'esConductor')::boolean, false),
            nullif(x->>'pieza', ''), nullif(x->>'cama', ''), nullif(x->>'observacion', ''),
            coalesce((x->>'deTurno')::boolean, true));
  END LOOP;

  INSERT INTO guardias_emergencias (guardia_id, parte_id)
  SELECT g.id, v::bigint FROM jsonb_array_elements_text(coalesce(p_datos->'parteIds', '[]'::jsonb)) v
  ON CONFLICT DO NOTHING;

  PERFORM _pd_audit('guardia', 'EDITAR', g.uid, a, v_antes, _pd_guardia_json(g.id));
  RETURN jsonb_build_object('id', g.id, 'uid', g.uid, 'version', g.version);
END $function$;

notify pgrst, 'reload schema';
