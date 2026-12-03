-- Resumen anual de la compañía («La Segunda en <año>»), para la tarjeta de Inicio en diciembre y enero.
-- Lo ven el Administrador de sistema, el rol «Oficial» y quien tenga el menú «Estadísticas» del panel.
-- Mismo criterio que el resumen personal: emergencias = partes reales con acto 10-x o 6-x; duración
-- = término − inicio (+24 h si cruza la medianoche), ignorando vacías o mayores a 12 h.
-- Sin guardias (sus estadísticas aún no están al día).

CREATE OR REPLACE FUNCTION public.pd_resumen_cia(p_token uuid, p_anio int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  a jsonb := _pd_actor(p_token);
  d1 date; d2 date;
  v_res jsonb;
BEGIN
  IF NOT ((a->>'admin')::boolean OR a->>'permisos' = 'Oficial'
          OR EXISTS (SELECT 1 FROM usuarios u WHERE u.usuario = a->>'clave' AND 'estadisticas' = ANY (coalesce(u.admin_menus, '{}')))) THEN
    RAISE EXCEPTION 'El resumen de la compañía es solo para la oficialidad';
  END IF;
  IF p_anio IS NULL OR p_anio < 2000 OR p_anio > 2100 THEN RAISE EXCEPTION 'Año no válido'; END IF;
  d1 := make_date(p_anio, 1, 1); d2 := make_date(p_anio, 12, 31);

  WITH em AS (
    SELECT p.id, p.fecha_inicio, p.hora_inicio, btrim(p.tipo_acto) AS tipo,
      substring(regexp_replace(btrim(p.tipo_acto), '[–—]', '-', 'g') FROM '^(\d+(?:-\d+)?)') AS fam,
      CASE WHEN p.hora_inicio IS NULL OR p.hora_termino IS NULL THEN NULL
           ELSE (extract(epoch FROM (p.hora_termino - p.hora_inicio))::int / 60 + 1440) % 1440 END AS dur
    FROM partes_emergencia p
    WHERE NOT p.es_prueba AND p.fecha_inicio BETWEEN d1 AND d2 AND p.tipo_acto ~ '^\s*(10|6)\s*([-–—]|$)'
  ), e AS (SELECT em.*, CASE WHEN dur > 0 AND dur <= 720 THEN dur END AS dmin FROM em),
  asis AS (SELECT DISTINCT s.parte_id, s.clave FROM partes_asistencia s JOIN e ON e.id = s.parte_id)
  SELECT jsonb_build_object(
    'anio', p_anio,
    'hasta', (SELECT max(fecha_inicio) FROM e),
    'total', (SELECT count(*) FROM e),
    'minutos', coalesce((SELECT sum(dmin) FROM e), 0),
    'larga', (SELECT jsonb_build_object('min', dmin, 'fecha', fecha_inicio, 'tipo', tipo)
              FROM e WHERE dmin IS NOT NULL ORDER BY dmin DESC, fecha_inicio LIMIT 1),
    'diaPeak', (SELECT jsonb_build_object('fecha', fecha_inicio, 'n', count(*))
                FROM e GROUP BY fecha_inicio ORDER BY count(*) DESC, fecha_inicio LIMIT 1),
    'tipos', coalesce((SELECT jsonb_agg(jsonb_build_object('acto', t.fam, 'n', t.n) ORDER BY t.n DESC, t.fam)
              FROM (SELECT coalesce(fam, 'Otros') fam, count(*) n FROM e GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 5) t), '[]'::jsonb),
    'carros', coalesce((SELECT jsonb_agg(jsonb_build_object('unidad', c.unidad, 'n', c.n) ORDER BY c.n DESC, c.unidad)
              FROM (SELECT btrim(u.unidad) unidad, count(DISTINCT u.parte_id) n FROM partes_unidades u JOIN e ON e.id = u.parte_id
                    WHERE coalesce(btrim(u.unidad), '') <> '' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6) c), '[]'::jsonb),
    'top', coalesce((SELECT jsonb_agg(jsonb_build_object('clave', t.clave, 'nombre', t.nombre, 'n', t.n) ORDER BY t.n DESC, t.clave)
              FROM (SELECT x.clave, coalesce(max(u.nombre_persona), max(s.nombre), x.clave) nombre, count(*) n
                    FROM asis x LEFT JOIN usuarios u ON u.usuario = x.clave
                    LEFT JOIN partes_asistencia s ON s.parte_id = x.parte_id AND s.clave = x.clave
                    GROUP BY x.clave ORDER BY 3 DESC, 1 LIMIT 5) t), '[]'::jsonb),
    'meses', (SELECT jsonb_agg(coalesce(x.n, 0) ORDER BY gs.m) FROM generate_series(1, 12) gs(m)
              LEFT JOIN (SELECT extract(month FROM fecha_inicio)::int m, count(*) n FROM e GROUP BY 1) x ON x.m = gs.m),
    'dias', (SELECT jsonb_agg(coalesce(x.n, 0) ORDER BY gs.d) FROM generate_series(1, 7) gs(d)
              LEFT JOIN (SELECT extract(isodow FROM fecha_inicio)::int d, count(*) n FROM e GROUP BY 1) x ON x.d = gs.d),
    'horas', (SELECT jsonb_agg(coalesce(x.n, 0) ORDER BY gs.h) FROM generate_series(0, 23) gs(h)
              LEFT JOIN (SELECT extract(hour FROM hora_inicio)::int h, count(*) n FROM e WHERE hora_inicio IS NOT NULL GROUP BY 1) x ON x.h = gs.h),
    'asistencias', (SELECT count(*) FROM asis),
    'voluntarios', (SELECT count(DISTINCT clave) FROM asis)
  ) INTO v_res;
  RETURN v_res;
END $function$;

REVOKE ALL ON FUNCTION public.pd_resumen_cia(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pd_resumen_cia(uuid, int) TO anon, authenticated;
