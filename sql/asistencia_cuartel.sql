-- Asistencia «cubrió cuartel» en los partes de emergencia.
-- Cada asistente queda como «fue al llamado» (cuartel = false, igual que todos los partes anteriores)
-- o «cubrió cuartel» (cuartel = true): no fue al lugar de la emergencia pero dejó el cuartel operativo.
-- Ambos cuentan como asistencia; las estadísticas permiten separarlos y el PDF marca X (llamado) u O (cuartel).
-- Compatible con la versión anterior de la app: si no se envía `cuartel`, se guarda como false.
--
-- Cambios:
--   partes_asistencia.cuartel (boolean, default false)
--   pd_guardar_emergencia     lee `cuartel` de cada asistente
--   pd_admin_guardar_parte    lee `cuartel` de cada asistente
--   pd_admin_stats_datos      'a' pasa de [clave, categoria] a [clave, categoria, cuartel]
--   pd_payload_pdf            agrega 'asistenciaCuartel' (claves marcadas solo como cuartel)
-- pd_admin_obtener_parte, pd_stats_ver_parte y pd_admin_emergencias ya devuelven to_jsonb(fila): incluyen `cuartel` sin cambios.

alter table public.partes_asistencia add column if not exists cuartel boolean not null default false;

CREATE OR REPLACE FUNCTION public.pd_guardar_emergencia(p_token uuid, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a jsonb := _pd_actor(p_token);
  v_fecha date := nullif(p_datos->>'fechaInicio', '')::date;
  v_anio int; v_num int; v_id bigint; v_codigo text; x jsonb;
begin
  if v_fecha is null then raise exception 'Falta la fecha de inicio'; end if;
  v_anio := extract(year from v_fecha)::int;

  perform pg_advisory_xact_lock(hashtext('pd_parte_' || v_anio));
  select coalesce(max(numero), 0) + 1 into v_num from partes_emergencia where anio = v_anio;
  v_codigo := v_anio || '-' || lpad(v_num::text, 3, '0');

  insert into partes_emergencia (
    codigo, anio, numero, es_prueba, reportado_por, reportado_por_nombre,
    fecha_inicio, hora_inicio, hora_termino, hora_cierre, mando_cbpm, mando_compania,
    maquinas_concurrentes, tipo_acto, direccion, ciudad, propietario_rut, encargado_rut, contacto,
    observaciones_antecedentes, material_mayor, bomba_interna, observaciones_material_mayor, pdf_estado
  ) values (
    v_codigo, v_anio, v_num, false, a->>'clave', a->>'nombre',
    v_fecha, nullif(p_datos->>'horaInicio', '')::time, nullif(p_datos->>'horaTermino', '')::time,
    nullif(p_datos->>'horaCierre', '')::time, nullif(p_datos->>'mandoCBPM', ''), nullif(p_datos->>'mandoCompania', ''),
    nullif(p_datos->>'maquinas', ''), nullif(p_datos->>'tipoActo', ''), nullif(p_datos->>'direccion', ''),
    nullif(p_datos->>'ciudad', ''), nullif(p_datos->>'propietarioRut', ''), nullif(p_datos->>'encargadoRut', ''),
    nullif(p_datos->>'contacto', ''), nullif(p_datos->>'observacionesAntecedentes', ''),
    array(select jsonb_array_elements_text(coalesce(p_datos->'materialMayor', '[]'::jsonb))),
    array(select jsonb_array_elements_text(coalesce(p_datos->'bombaInterna', '[]'::jsonb))),
    nullif(p_datos->>'observacionesMaterialMayor', ''), 'pendiente'
  ) returning id into v_id;

  for x in select value from jsonb_array_elements(coalesce(p_datos->'unidades', '[]'::jsonb)) loop
    insert into partes_unidades (parte_id, unidad, conductor, km_salida, km_regreso, bomba_interna, material_menor)
    values (v_id, x->>'unidad', nullif(x->>'conductor', ''), nullif(x->>'kmSalida', ''), nullif(x->>'kmRegreso', ''),
            coalesce((x->>'bombaInterna')::boolean, false), nullif(x->>'materialMenor', ''));
  end loop;

  for x in select value from jsonb_array_elements(coalesce(p_datos->'asistentes', '[]'::jsonb)) loop
    insert into partes_asistencia (parte_id, clave, nombre, categoria, cuartel)
    values (v_id, x->>'clave', x->>'nombre', x->>'categoria', coalesce((x->>'cuartel')::boolean, false));
  end loop;

  perform _pd_audit('parte', 'CREAR', v_codigo, a, null, p_datos);
  return jsonb_build_object('id', v_id, 'codigo', v_codigo);
end $function$;

CREATE OR REPLACE FUNCTION public.pd_admin_guardar_parte(p_token uuid, p_id bigint, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sesion public.sesiones%ROWTYPE;
  v_antes jsonb;
  v_despues jsonb;
  v_parte jsonb;
BEGIN
  SELECT * INTO v_sesion FROM public.sesiones
  WHERE token = p_token AND expira_en > now()
    AND permisos = 'Administrador de sistema';
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesión inválida o sin permisos de administrador'; END IF;
  IF p_datos IS NULL OR jsonb_typeof(p_datos->'parte') <> 'object' THEN
    RAISE EXCEPTION 'Los datos del parte tienen un formato inválido';
  END IF;

  SELECT to_jsonb(p) INTO v_antes FROM public.partes_emergencia p WHERE p.id = p_id FOR UPDATE;
  IF v_antes IS NULL THEN RAISE EXCEPTION 'No existe el parte solicitado'; END IF;
  v_parte := p_datos->'parte';

  UPDATE public.partes_emergencia SET
    codigo = COALESCE(v_parte->>'codigo',codigo),
    anio = COALESCE(NULLIF(v_parte->>'anio','')::integer,anio),
    numero = COALESCE(NULLIF(v_parte->>'numero','')::integer,numero),
    es_prueba = COALESCE(NULLIF(v_parte->>'es_prueba','')::boolean,es_prueba),
    reportado_por = COALESCE(v_parte->>'reportado_por',reportado_por),
    reportado_por_nombre = COALESCE(v_parte->>'reportado_por_nombre',reportado_por_nombre),
    fecha_inicio = COALESCE(NULLIF(v_parte->>'fecha_inicio','')::date,fecha_inicio),
    hora_inicio = COALESCE(NULLIF(v_parte->>'hora_inicio','')::time,hora_inicio),
    hora_termino = COALESCE(NULLIF(v_parte->>'hora_termino','')::time,hora_termino),
    hora_cierre = COALESCE(NULLIF(v_parte->>'hora_cierre','')::time,hora_cierre),
    mando_cbpm = COALESCE(v_parte->>'mando_cbpm',mando_cbpm),
    mando_compania = COALESCE(v_parte->>'mando_compania',mando_compania),
    maquinas_concurrentes = v_parte->>'maquinas_concurrentes',
    tipo_acto = COALESCE(v_parte->>'tipo_acto',tipo_acto),
    direccion = COALESCE(v_parte->>'direccion',direccion),
    ciudad = COALESCE(v_parte->>'ciudad',ciudad),
    propietario_rut = v_parte->>'propietario_rut',
    encargado_rut = v_parte->>'encargado_rut',
    contacto = v_parte->>'contacto',
    observaciones_antecedentes = v_parte->>'observaciones_antecedentes',
    material_mayor = ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_parte->'material_mayor','[]'::jsonb))),
    bomba_interna = ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_parte->'bomba_interna','[]'::jsonb))),
    observaciones_material_mayor = v_parte->>'observaciones_material_mayor'
  WHERE id = p_id;

  DELETE FROM public.partes_unidades WHERE parte_id = p_id;
  INSERT INTO public.partes_unidades(parte_id,unidad,conductor,km_salida,km_regreso,bomba_interna,material_menor)
  SELECT p_id,x.unidad,x.conductor,x.km_salida,x.km_regreso,COALESCE(x.bomba_interna,false),x.material_menor
  FROM jsonb_to_recordset(COALESCE(p_datos->'unidades','[]'::jsonb))
    AS x(unidad text,conductor text,km_salida text,km_regreso text,bomba_interna boolean,material_menor text);

  DELETE FROM public.partes_asistencia WHERE parte_id = p_id;
  INSERT INTO public.partes_asistencia(parte_id,clave,nombre,categoria,cuartel)
  SELECT p_id,x.clave,x.nombre,x.categoria,COALESCE(x.cuartel,false)
  FROM jsonb_to_recordset(COALESCE(p_datos->'asistencia','[]'::jsonb))
    AS x(clave text,nombre text,categoria text,cuartel boolean);

  SELECT to_jsonb(p) INTO v_despues FROM public.partes_emergencia p WHERE p.id = p_id;
  INSERT INTO public.auditoria_pd(fecha,entidad,accion,referencia,clave,nombre,antes,despues)
  VALUES(now(),'parte','actualizar_admin',v_despues->>'codigo',v_sesion.usuario,
    v_despues->>'reportado_por_nombre',v_antes,v_despues);

  RETURN jsonb_build_object('ok',true,'id',p_id,'codigo',v_despues->>'codigo');
END;
$function$;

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
        'a', COALESCE((SELECT jsonb_agg(jsonb_build_array(s.clave, s.categoria, s.cuartel)) FROM public.partes_asistencia s WHERE s.parte_id = p.id), '[]'::jsonb)
      ) ORDER BY p.fecha_inicio, p.id) FROM public.partes_emergencia p), '[]'::jsonb),
    'guardias', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', g.id, 'f', g.fecha, 't', g.tipo, 'x', g.creado_por = 'Importación Excel',
        'i', COALESCE((SELECT jsonb_agg(jsonb_build_array(i.clave, COALESCE(i.de_turno,false), COALESCE(i.observacion,''), COALESCE(i.es_jefe,false), COALESCE(i.es_conductor,false))) FROM public.guardias_integrantes i WHERE i.guardia_id = g.id), '[]'::jsonb)
      ) ORDER BY g.fecha, g.tipo) FROM public.guardias g), '[]'::jsonb),
    'personas', COALESCE((SELECT jsonb_agg(jsonb_build_array(u.usuario, u.nombre_persona, u.categoria, COALESCE(u.lista,false), u.permisos) ORDER BY u.nombre_persona) FROM public.usuarios u), '[]'::jsonb)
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
      'conductor'    || k, coalesce(_pd_persona_nombre(x.conductor) || ' ' || x.conductor, x.conductor, ''),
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
