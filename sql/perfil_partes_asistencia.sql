-- PortalZweite · Mi perfil: agrega 'partesAsistencia' (todos los partes con asistencia de la persona en el período,
-- marcando cuáles fueron en guardia). Se mantiene 'emergenciasFuera' por compatibilidad con la app anterior.
-- Ya aplicada en Supabase; se guarda aquí como respaldo.
CREATE OR REPLACE FUNCTION public.pd_perfil(p_token uuid, p_clave text, p_desde date, p_hasta date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a jsonb := _pd_actor(p_token);
  c text := coalesce(nullif(p_clave, ''), a->>'clave');
  hoy date := (now() at time zone 'America/Santiago')::date;
  d1 date := coalesce(p_desde, date_trunc('month', hoy)::date);
  d2 date := coalesce(p_hasta, (date_trunc('month', hoy) + interval '1 month - 1 day')::date);
  v_total int; v_asist int; v_enguardia int; v_fuera jsonb; v_partes jsonb;
  dv int; dc int; dj int; nv int; nc int; nj int;
begin
  select count(*) into v_total from guardias where fecha between d1 and d2;

  select count(distinct g.id),
    count(*) filter (where g.tipo = 'Diurna'   and not i.es_jefe and not i.es_conductor),
    count(*) filter (where g.tipo = 'Diurna'   and i.es_conductor),
    count(*) filter (where g.tipo = 'Diurna'   and i.es_jefe),
    count(*) filter (where g.tipo = 'Nocturna' and not i.es_jefe and not i.es_conductor),
    count(*) filter (where g.tipo = 'Nocturna' and i.es_conductor),
    count(*) filter (where g.tipo = 'Nocturna' and i.es_jefe)
  into v_asist, dv, dc, dj, nv, nc, nj
  from guardias g join guardias_integrantes i on i.guardia_id = g.id
  where g.fecha between d1 and d2 and i.clave = c;

  select coalesce(jsonb_agg(jsonb_build_object(
           'codigo', x.codigo, 'fecha', x.fecha_inicio, 'tipoActo', x.tipo_acto, 'enGuardia', x.en_guardia)
           order by x.fecha_inicio desc, x.id desc), '[]'::jsonb),
         count(*) filter (where x.en_guardia),
         coalesce(jsonb_agg(jsonb_build_object(
           'codigo', x.codigo, 'fecha', x.fecha_inicio, 'tipoActo', x.tipo_acto, 'enGuardia', false)
           order by x.fecha_inicio desc, x.id desc) filter (where not x.en_guardia), '[]'::jsonb)
  into v_partes, v_enguardia, v_fuera
  from (
    select p.id, p.codigo, p.fecha_inicio, p.tipo_acto,
           exists (select 1 from guardias_emergencias ge where ge.parte_id = p.id) as en_guardia
    from partes_emergencia p
    where not p.es_prueba and p.fecha_inicio between d1 and d2
      and exists (select 1 from partes_asistencia s where s.parte_id = p.id and s.clave = c)
  ) x;

  return jsonb_build_object(
    'desde', to_char(d1, 'YYYY-MM-DD'), 'hasta', to_char(d2, 'YYYY-MM-DD'),
    'diurnaV', dv, 'diurnaC', dc, 'diurnaJ', dj,
    'nocturnaV', nv, 'nocturnaC', nc, 'nocturnaJ', nj,
    'totalGuardias', v_asist, 'emergenciasEnGuardia', v_enguardia,
    'pctAsistencia', case when v_total = 0 then 0 else round(100.0 * v_asist / v_total, 1) end,
    'partesAsistencia', v_partes,
    'emergenciasFuera', v_fuera
  );
end $function$;
