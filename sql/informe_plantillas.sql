-- Plantillas compartidas del «Informe personalizado» (Estadísticas → Informes en PDF).
-- Las ve y usa quien tiene el menú «Estadísticas»; solo quien la creó o el Administrador de sistema puede cambiarla o eliminarla.
-- `config` guarda la definición del informe (qué estadísticas, opciones, orden y textos), nunca los resultados.
--   pd_informe_plantillas(p_token) · pd_informe_plantilla_guardar(p_token, p_id, p_nombre, p_config) · pd_informe_plantilla_eliminar(p_token, p_id)

create table if not exists public.pd_informes_plantillas (
  id bigint generated always as identity primary key,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 80),
  config jsonb not null check (jsonb_typeof(config) = 'object' and pg_column_size(config) <= 65536),
  creado_por text not null,
  creado_por_nombre text not null default '',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create unique index if not exists pd_informes_plantillas_nombre on public.pd_informes_plantillas (lower(btrim(nombre)));
alter table public.pd_informes_plantillas enable row level security;
revoke all on public.pd_informes_plantillas from anon, authenticated;

CREATE OR REPLACE FUNCTION public.pd_informe_plantillas(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_a jsonb;
BEGIN
  PERFORM _pd_exigir_menu(p_token, 'estadisticas');
  v_a := _pd_actor(p_token);
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'config', t.config, 'autor', t.creado_por, 'autor_nombre', t.creado_por_nombre,
      'actualizado_en', t.actualizado_en, 'editable', (v_a->>'admin')::boolean OR t.creado_por = v_a->>'clave') ORDER BY lower(t.nombre))
    FROM pd_informes_plantillas t), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_informe_plantilla_guardar(p_token uuid, p_id bigint, p_nombre text, p_config jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_a jsonb; v_antes pd_informes_plantillas; v_id bigint; v_nombre text := btrim(coalesce(p_nombre, ''));
BEGIN
  PERFORM _pd_exigir_menu(p_token, 'estadisticas');
  v_a := _pd_actor(p_token);
  IF v_nombre = '' THEN RAISE EXCEPTION 'Escribe el nombre de la plantilla'; END IF;
  IF char_length(v_nombre) > 80 THEN RAISE EXCEPTION 'El nombre puede tener hasta 80 caracteres'; END IF;
  IF p_config IS NULL OR jsonb_typeof(p_config) <> 'object' THEN RAISE EXCEPTION 'La plantilla no es válida'; END IF;
  IF pg_column_size(p_config) > 65536 THEN RAISE EXCEPTION 'La plantilla es demasiado grande. Acorta los textos.'; END IF;
  IF EXISTS (SELECT 1 FROM pd_informes_plantillas WHERE lower(btrim(nombre)) = lower(v_nombre) AND id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'Ya existe una plantilla llamada «%»', v_nombre;
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO pd_informes_plantillas(nombre, config, creado_por, creado_por_nombre)
    VALUES (v_nombre, p_config, v_a->>'clave', v_a->>'nombre') RETURNING id INTO v_id;
  ELSE
    SELECT * INTO v_antes FROM pd_informes_plantillas WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'La plantilla ya no existe'; END IF;
    IF NOT ((v_a->>'admin')::boolean OR v_antes.creado_por = v_a->>'clave') THEN
      RAISE EXCEPTION 'Solo quien creó la plantilla o el Administrador de sistema puede cambiarla';
    END IF;
    UPDATE pd_informes_plantillas SET nombre = v_nombre, config = p_config, actualizado_en = now() WHERE id = p_id;
    v_id := p_id;
  END IF;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'informe', CASE WHEN p_id IS NULL THEN 'crear_plantilla' ELSE 'editar_plantilla' END, v_nombre, v_a->>'clave', v_a->>'nombre',
          CASE WHEN p_id IS NULL THEN NULL ELSE jsonb_build_object('nombre', v_antes.nombre) END, jsonb_build_object('nombre', v_nombre));
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END $function$;

CREATE OR REPLACE FUNCTION public.pd_informe_plantilla_eliminar(p_token uuid, p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_a jsonb; v_antes pd_informes_plantillas;
BEGIN
  PERFORM _pd_exigir_menu(p_token, 'estadisticas');
  v_a := _pd_actor(p_token);
  SELECT * INTO v_antes FROM pd_informes_plantillas WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'La plantilla ya no existe'; END IF;
  IF NOT ((v_a->>'admin')::boolean OR v_antes.creado_por = v_a->>'clave') THEN
    RAISE EXCEPTION 'Solo quien creó la plantilla o el Administrador de sistema puede eliminarla';
  END IF;
  DELETE FROM pd_informes_plantillas WHERE id = p_id;
  INSERT INTO auditoria_pd(fecha, entidad, accion, referencia, clave, nombre, antes, despues)
  VALUES (now(), 'informe', 'eliminar_plantilla', v_antes.nombre, v_a->>'clave', v_a->>'nombre',
          jsonb_build_object('nombre', v_antes.nombre, 'autor', v_antes.creado_por, 'config', v_antes.config), NULL);
  RETURN jsonb_build_object('ok', true);
END $function$;

revoke all on function public.pd_informe_plantillas(uuid), public.pd_informe_plantilla_guardar(uuid, bigint, text, jsonb), public.pd_informe_plantilla_eliminar(uuid, bigint) from public;
grant execute on function public.pd_informe_plantillas(uuid), public.pd_informe_plantilla_guardar(uuid, bigint, text, jsonb), public.pd_informe_plantilla_eliminar(uuid, bigint) to anon, authenticated;
