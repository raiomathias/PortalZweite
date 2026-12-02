-- Resumen anual de un voluntario («Tu año en la Segunda», en Mi perfil).
-- Cada persona ve el suyo; el Administrador de sistema puede pedir el de cualquiera (p_clave).
-- «Emergencias» = partes reales cuyo acto es 10-x o 6-x (sin citaciones, ejercicios ni asambleas).
-- Duración = hora de término − hora de inicio (+24 h si cruza la medianoche); se ignoran las
-- vacías o mayores a 12 h, igual que en Estadísticas.
-- Guardias = aquellas en que la persona figura sin inasistencia («Justificado…» / «Falla…»).

CREATE OR REPLACE FUNCTION public.pd_resumen_anual(p_token uuid, p_anio int, p_clave text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  a jsonb := _pd_actor(p_token);
  c text := coalesce(nullif(btrim(p_clave), ''), a->>'clave');
  d1 date; d2 date;
  v_nombre text;
  v_res jsonb;
BEGIN
  IF c IS DISTINCT FROM a->>'clave' AND NOT (a->>'admin')::boolean THEN
    RAISE EXCEPTION 'Solo puedes ver tu propio resumen anual';
  END IF;
  IF p_anio IS NULL OR p_anio < 2000 OR p_anio > 2100 THEN RAISE EXCEPTION 'Año no válido'; END IF;
  d1 := make_date(p_anio, 1, 1); d2 := make_date(p_anio, 12, 31);

  SELECT u.nombre_persona INTO v_nombre FROM usuarios u WHERE u.usuario = c;
  IF v_nombre IS NULL THEN RAISE EXCEPTION 'No existe la persona con clave %', c; END IF;

  WITH em AS (           -- emergencias de la compañía en el año
    SELECT p.id, p.fecha_inicio, p.tipo_acto,
      CASE WHEN p.hora_inicio IS NULL OR p.hora_termino IS NULL THEN NULL
           ELSE (extract(epoch FROM (p.hora_termino - p.hora_inicio))::int / 60 + 1440) % 1440 END AS dur
    FROM partes_emergencia p
    WHERE NOT p.es_prueba AND p.fecha_inicio BETWEEN d1 AND d2
      AND p.tipo_acto ~ '^\s*(10|6)\s*([-–—]|$)'
  ), mias AS (
    SELECT e.*, CASE WHEN e.dur > 0 AND e.dur <= 720 THEN e.dur END AS dmin,
      substring(regexp_replace(btrim(e.tipo_acto), '[–—]', '-', 'g') FROM '^(\d+(?:-\d+)?)') AS fam
    FROM em e WHERE EXISTS (SELECT 1 FROM partes_asistencia s WHERE s.parte_id = e.id AND s.clave = c)
  ), gu AS (
    SELECT DISTINCT ON (g.id) g.id, g.tipo, i.es_jefe, i.es_conductor
    FROM guardias g JOIN guardias_integrantes i ON i.guardia_id = g.id
    WHERE g.fecha BETWEEN d1 AND d2 AND i.clave = c
      AND NOT (NOT coalesce(i.de_turno, false)
               AND coalesce(i.observacion, '') ~* '^\s*(falla|injustificad[oa]s?|justificad[oa]s?)(\s|$|[–—:·,-])')
    ORDER BY g.id, i.es_jefe DESC, i.es_conductor DESC
  )
  SELECT jsonb_build_object(
    'anio', p_anio, 'clave', c, 'nombre', v_nombre,
    'emergencias', (SELECT count(*) FROM mias),
    'totalCia', (SELECT count(*) FROM em),
    'minutos', coalesce((SELECT sum(dmin) FROM mias), 0),
    'conDuracion', (SELECT count(dmin) FROM mias),
    'larga', (SELECT jsonb_build_object('min', m.dmin, 'fecha', m.fecha_inicio, 'tipo', btrim(m.tipo_acto))
              FROM mias m WHERE m.dmin IS NOT NULL ORDER BY m.dmin DESC, m.fecha_inicio LIMIT 1),
    'tipos', coalesce((SELECT jsonb_agg(jsonb_build_object('acto', t.fam, 'n', t.n) ORDER BY t.n DESC, t.fam)
              FROM (SELECT coalesce(fam, 'Otros') fam, count(*) n FROM mias GROUP BY 1) t), '[]'::jsonb),
    'meses', (SELECT jsonb_agg(coalesce(x.n, 0) ORDER BY gs.m)
              FROM generate_series(1, 12) gs(m)
              LEFT JOIN (SELECT extract(month FROM fecha_inicio)::int m, count(*) n FROM mias GROUP BY 1) x ON x.m = gs.m),
    'guardias', (SELECT count(*) FROM gu),
    'noches', (SELECT count(*) FROM gu WHERE tipo = 'Nocturna'),
    'jefe', (SELECT count(*) FROM gu WHERE es_jefe),
    'conductor', (SELECT count(*) FROM gu WHERE es_conductor AND NOT es_jefe),
    'companero', (SELECT jsonb_build_object('clave', s.clave, 'nombre', coalesce(max(u.nombre_persona), max(s.nombre)), 'juntos', count(DISTINCT s.parte_id))
                  FROM partes_asistencia s JOIN mias m ON m.id = s.parte_id
                  LEFT JOIN usuarios u ON u.usuario = s.clave
                  WHERE s.clave <> c
                  GROUP BY s.clave ORDER BY count(DISTINCT s.parte_id) DESC, s.clave LIMIT 1)
  ) INTO v_res;
  RETURN v_res;
END $function$;

REVOKE ALL ON FUNCTION public.pd_resumen_anual(uuid, int, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pd_resumen_anual(uuid, int, text) TO anon, authenticated;
