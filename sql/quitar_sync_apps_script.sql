-- Se deja de usar Apps Script: el PDF del parte se genera en el navegador al abrirlo
-- (src/lib/pdf/parte.ts) y ya no se sincroniza nada con Google Sheets ni Drive.
-- Quita los webhooks que enviaban cada cambio de partes al Apps Script.
-- Las columnas pdf_estado / pdf_url / slides_url / pdf_error y la función pd_actualizar_pdf
-- quedan en la base como historial (la app ya no las usa).

drop trigger if exists "sync-partes-emergencia"         on public.partes_emergencia;
drop trigger if exists "sync-partes-emergencia-delete"  on public.partes_emergencia;
drop trigger if exists "sync-partes-unidades"           on public.partes_unidades;
drop trigger if exists "sync-partes-unidades-delete"    on public.partes_unidades;
drop trigger if exists "sync-partes-asistencia"         on public.partes_asistencia;
drop trigger if exists "sync-partes-asistencia-delete"  on public.partes_asistencia;

-- Para volver atrás (ejemplo con una de las seis):
-- create trigger "sync-partes-emergencia" after insert or update on public.partes_emergencia
--   for each row execute function supabase_functions.http_request(
--     'https://script.google.com/macros/s/<ID>/exec', 'POST', '{"Content-type":"application/json"}', '{}', '5000');
