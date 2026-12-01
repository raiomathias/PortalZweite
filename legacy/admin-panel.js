// PORTAL ZWEITE · Panel administrador de partes · v1.5
// Se carga después de portal.js y amplía/sobrescribe sus vistas de administración.
function mostrarAdminTab(nombre) {
  if (!puedeMenuAdmin(nombre)) { alert(nombre === 'personal' ? 'Acceso exclusivo al administrador de sistema.' : 'No tienes acceso a este menú del panel.'); return; }
  ADMIN_TAB_ACTUAL = nombre;
  document.querySelectorAll('[data-admintab]').forEach(b => b.classList.toggle('activo', b.dataset.admintab === nombre));
  if (nombre === 'emergencias') renderAdminEmergencias();
  if (nombre === 'guardias') renderAdminGuardias();
  if (nombre === 'auditoria') renderAdminAuditoria();
  if (nombre === 'personal') renderAdminPersonal();
}
function renderAdminEmergencias() {
  const cont = document.getElementById('contenidoAdmin');
  cont.innerHTML = '<section class="admin-resumen"><div class="admin-resumen-cabecera"><div><h2>Partes de emergencia</h2><p>Consulta y administra la ficha completa de cada parte.</p></div><button class="btn-secundario" onclick="cargarAdminEmergencias()">↻ Actualizar</button></div><div class="admin-kpis" id="adEmKpis"></div></section><div class="auditoria-filtros admin-em-filtros"><input id="adEmTexto" placeholder="Buscar código, dirección, acto, reportante o ciudad..." aria-label="Buscar partes"><input id="adEmDesde" type="date" aria-label="Fecha desde"><input id="adEmHasta" type="date" aria-label="Fecha hasta"><select id="adEmPruebas" aria-label="Tipo de parte"><option value="reales">Solo reales</option><option value="pruebas">Solo de prueba</option><option value="todas">Todas</option></select><button class="btn-secundario" onclick="cargarAdminEmergencias()">Aplicar filtros</button><button class="btn-texto" onclick="limpiarFiltrosAdminEmergencias()">Limpiar</button></div><div id="adEmEstado" class="nota" role="status"></div><div id="adEmLista" class="admin-partes-lista"></div>';
  ['adEmTexto','adEmDesde','adEmHasta','adEmPruebas'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener(id === 'adEmTexto' ? 'input' : 'change', () => {
      if (id === 'adEmTexto') { clearTimeout(window.__adminParteFiltroTimer); window.__adminParteFiltroTimer = setTimeout(cargarAdminEmergencias, 250); }
      else cargarAdminEmergencias();
    });
  });
  cargarAdminEmergencias();
}
function limpiarFiltrosAdminEmergencias() {
  ['adEmTexto','adEmDesde','adEmHasta'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const p = document.getElementById('adEmPruebas'); if (p) p.value = 'reales';
  cargarAdminEmergencias();
}
async function cargarAdminEmergencias() {
  const lista = document.getElementById('adEmLista'); if (!lista) return;
  lista.innerHTML = '<p class="nota">Cargando partes...</p>';
  const { data, error } = await cliente.rpc('pd_admin_emergencias', {
    p_token: SESION.token, p_texto: val('adEmTexto') || null,
    p_desde: val('adEmDesde') || null, p_hasta: val('adEmHasta') || null, p_pruebas: val('adEmPruebas') || 'reales'
  });
  if (error) { lista.innerHTML = '<div class="admin-vacio admin-error"><strong>No se pudieron cargar los partes</strong><p>' + escapeHtml(error.message) + '</p><p class="nota">Comprueba que las funciones SQL estén instaladas.</p></div>'; return; }
  const partes = Array.isArray(data) ? data : [], reales = partes.filter(p => !p.es_prueba).length, esAdm = esAdminSistema();
  document.getElementById('adEmKpis').innerHTML =
    '<div class="admin-kpi"><span>Partes encontrados</span><strong>' + partes.length + '</strong></div>' +
    '<div class="admin-kpi"><span>Reales</span><strong>' + reales + '</strong></div>' +
    '<div class="admin-kpi"><span>De prueba</span><strong>' + (partes.length-reales) + '</strong></div>' +
    '<div class="admin-kpi"><span>PDF con error</span><strong>' + partes.filter(p => p.pdf_estado === 'error').length + '</strong></div>';
  document.getElementById('adEmEstado').textContent = partes.length + ' parte(s). Abre la ficha para consultar y editar todos sus datos.';
  if (!partes.length) { lista.innerHTML = '<div class="admin-vacio"><strong>No hay partes que coincidan</strong><p>Prueba otras fechas o limpia los filtros.</p></div>'; return; }
  lista.innerHTML = partes.map(p => {
    const mat = Array.isArray(p.material_mayor) ? p.material_mayor : [];
    return '<article class="admin-parte-card"><div class="admin-parte-principal"><div class="admin-parte-titulo"><strong>' + escapeHtml(p.codigo || ('Parte #' + p.id)) + '</strong><span class="badge ' + (p.es_prueba ? 'badge-warning':'badge-success') + '">' + (p.es_prueba?'PRUEBA':'REAL') + '</span><span class="badge ' + (p.pdf_estado==='ok'?'badge-success':p.pdf_estado==='error'?'badge-danger':'badge-warning') + '">PDF: ' + escapeHtml(p.pdf_estado || 'sin estado') + '</span></div><div class="admin-parte-datos"><span><b>Fecha:</b> ' + escapeHtml((p.fecha_inicio ? formatearFecha(p.fecha_inicio) : 'Sin fecha') + ' ' + (p.hora_inicio || '').slice(0,5)) + '</span><span><b>Acto:</b> ' + escapeHtml(p.tipo_acto || 'Sin especificar') + '</span><span><b>Ubicación:</b> ' + escapeHtml([p.direccion,p.ciudad].filter(Boolean).join(', ') || 'Sin ubicación') + '</span><span><b>Reportante:</b> ' + escapeHtml(p.reportado_por_nombre || p.reportado_por || 'Sin reportante') + '</span><span><b>Material mayor:</b> ' + escapeHtml(mat.join(', ') || 'No indicado') + '</span></div></div>' + (esAdm ? '<div class="admin-parte-acciones"><button class="btn-secundario" onclick="abrirEditorParteAdmin(' + Number(p.id) + ')">Ver y editar ficha completa →</button><button class="btn-texto" onclick="marcarPruebaAdmin(' + Number(p.id) + ', ' + (!p.es_prueba) + ')">' + (p.es_prueba ? 'Marcar como real':'Marcar como prueba') + '</button><button class="btn-texto" style="color:var(--color-error,#b42318)" onclick="eliminarParteAdmin(' + Number(p.id) + ')">Eliminar parte</button></div>' : '') + '</article>';
  }).join('');
}
function adminCampoParte(k,label,value,type) {
  const v = value === null || value === undefined ? '' : String(value);
  return '<label class="admin-campo">' + escapeHtml(label) + '<input id="apd_' + k + '" type="' + (type || 'text') + '" value="' + escapeHtml(v) + '"></label>';
}
function adminAreaParte(k,label,value) {
  const v = value === null || value === undefined ? '' : String(value);
  return '<label class="admin-campo admin-campo-ancho">' + escapeHtml(label) + '<textarea id="apd_' + k + '" rows="3">' + escapeHtml(v) + '</textarea></label>';
}
async function abrirEditorParteAdmin(id) {
  const modal = document.getElementById('modalAdminParte'), cuerpo = document.getElementById('adminParteModalContenido');
  cuerpo.innerHTML = '<p class="nota">Cargando ficha completa...</p>'; modal.classList.remove('oculto');
  const {data,error} = await cliente.rpc('pd_admin_obtener_parte',{p_token:SESION.token,p_id:id});
  if (error || !data || !data.parte) { cuerpo.innerHTML = '<h3>No se pudo abrir el parte</h3><p class="mensaje-error">' + escapeHtml(error ? error.message : 'No se recibieron los datos.') + '</p><button type="button" class="btn-secundario" onclick="cerrarEditorParteAdmin()">Cerrar</button>'; return; }
  const p=data.parte, unidades=(data.unidades||[]).map(u=>[u.unidad,u.conductor,u.km_salida,u.km_regreso,u.bomba_interna?'sí':'no',u.material_menor].map(x=>String(x||'').replace(/[|\r\n]/g,' ')).join(' | ')).join('\n');
  const asistencia=(data.asistencia||[]).map(x=>[x.clave,x.nombre,x.categoria].map(v=>String(v||'').replace(/[|\r\n]/g,' ')).join(' | ')).join('\n');
  cuerpo.innerHTML = '<div class="admin-editor-cabecera"><div><p class="nota">FICHA DE EMERGENCIA · ID ' + escapeHtml(p.id) + '</p><h2>Editar ' + escapeHtml(p.codigo||'parte') + '</h2><p>Los cambios incluyen los datos principales, unidades y asistencia.</p></div><button type="button" class="btn-icono admin-cerrar" onclick="cerrarEditorParteAdmin()" aria-label="Cerrar">✕</button></div>' +
  '<form id="formAdminParte" onsubmit="return guardarParteAdmin(event,'+Number(p.id)+')"><section class="admin-editor-seccion"><h3>Identificación y tiempos</h3><div class="admin-campos-grid">' +
  adminCampoParte('codigo','Código',p.codigo)+adminCampoParte('anio','Año',p.anio,'number')+adminCampoParte('numero','Número correlativo',p.numero,'number')+adminCampoParte('reportado_por','Usuario / clave reportante',p.reportado_por)+adminCampoParte('reportado_por_nombre','Nombre del reportante',p.reportado_por_nombre)+adminCampoParte('fecha_inicio','Fecha de inicio',p.fecha_inicio,'date')+adminCampoParte('hora_inicio','Hora de inicio',p.hora_inicio,'time')+adminCampoParte('hora_termino','Hora término',p.hora_termino,'time')+adminCampoParte('hora_cierre','Hora de cierre',p.hora_cierre,'time')+'<label class="admin-campo admin-check"><input type="checkbox" id="apd_es_prueba" '+(p.es_prueba?'checked':'')+'> Parte de prueba</label></div></section>' +
  '<section class="admin-editor-seccion"><h3>Mando, ubicación y clasificación</h3><div class="admin-campos-grid">'+adminCampoParte('mando_cbpm','Mando CBPM',p.mando_cbpm)+adminCampoParte('mando_compania','Mando de compañía',p.mando_compania)+adminCampoParte('maquinas_concurrentes','Máquinas concurrentes (separadas por coma)',p.maquinas_concurrentes)+adminCampoParte('tipo_acto','Tipo de acto',p.tipo_acto)+adminCampoParte('direccion','Dirección',p.direccion)+adminCampoParte('ciudad','Ciudad',p.ciudad)+adminCampoParte('propietario_rut','RUT propietario',p.propietario_rut)+adminCampoParte('encargado_rut','RUT encargado',p.encargado_rut)+adminCampoParte('contacto','Contacto',p.contacto)+'</div></section>' +
  '<section class="admin-editor-seccion"><h3>Antecedentes y recursos</h3><div class="admin-campos-grid">'+adminAreaParte('observaciones_antecedentes','Antecedentes y observaciones',p.observaciones_antecedentes)+adminCampoParte('material_mayor','Material mayor (separado por coma)',(p.material_mayor||[]).join(', '))+adminCampoParte('bomba_interna','Bomba interna (separada por coma)',(p.bomba_interna||[]).join(', '))+adminAreaParte('observaciones_material_mayor','Observaciones de material mayor',p.observaciones_material_mayor)+'</div></section>' +
  '<section class="admin-editor-seccion"><h3>Unidades participantes</h3><p class="nota">Una unidad por línea: Unidad | Conductor | KM salida | KM regreso | Bomba interna (sí/no) | Material menor. Unidades válidas: B-2, HX-2, H-2.</p><textarea id="apd_unidades" rows="5" spellcheck="false">'+escapeHtml(unidades)+'</textarea></section>' +
  '<section class="admin-editor-seccion"><h3>Asistencia</h3><p class="nota">Agrega personas desde el directorio completo buscando por clave radial o por una parte del nombre. También puedes corregir la lista manualmente abajo.</p>' +
   '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(140px,220px);gap:8px;margin:10px 0;"><input id="apd_buscar_personal" type="search" placeholder="Buscar clave radial o nombre..." autocomplete="off" aria-label="Buscar personal para asistencia"><select id="apd_categoria_nueva" aria-label="Categoría de asistencia"><option value="activos">Activos</option><option value="honorarios">Honorarios</option><option value="confederados">Confederados / canje</option><option value="aspirantes">Aspirantes</option></select></div>' +
   '<div id="apd_resultados_personal" style="max-height:220px;overflow:auto;border:1px solid var(--color-borde);border-radius:8px;margin-bottom:12px;"></div>' +
   '<p class="nota">Se muestra todo el personal disponible; al escribir se filtra por coincidencia parcial. Seleccionar una persona la agrega sin duplicar su clave dentro de la misma categoría.</p><textarea id="apd_asistencia" rows="7" spellcheck="false">'+escapeHtml(asistencia)+'</textarea></section>' +
   '<section class="admin-editor-seccion admin-metadatos"><h3>Documentos y trazabilidad</h3><div class="admin-campos-grid"><div><span class="nota">Creado en</span><strong>'+escapeHtml(p.creado_en||'—')+'</strong></div><div><span class="nota">Estado PDF</span><strong>'+escapeHtml(p.pdf_estado||'pendiente')+'</strong></div><div><span class="nota">PDF</span>'+(p.pdf_url?'<a href="'+escapeHtml(p.pdf_url)+'" target="_blank" rel="noopener noreferrer">Abrir PDF</a>':'Sin archivo')+'</div><div><span class="nota">Presentación</span>'+(p.slides_url?'<a href="'+escapeHtml(p.slides_url)+'" target="_blank" rel="noopener noreferrer">Abrir presentación</a>':'Sin archivo')+'</div>'+(p.pdf_error?'<div class="admin-campo-ancho"><span class="nota">Error PDF</span><p>'+escapeHtml(p.pdf_error)+'</p></div>':'')+(p.legacy?'<div class="admin-campo-ancho"><span class="nota">Datos heredados</span><pre class="admin-legacy">'+escapeHtml(JSON.stringify(p.legacy,null,2))+'</pre></div>':'')+'<div class="admin-campo-ancho"><span class="nota">Guardias asociadas</span><p>'+escapeHtml((data.guardias||[]).map(g=>g.uid).join(', ')||'Sin guardia asociada')+'</p></div></div></section>' +
  '<p id="adminParteMensaje" class="mensaje" role="status"></p><div class="admin-editor-acciones"><button type="button" class="btn-texto" onclick="cerrarEditorParteAdmin()">Cancelar</button><button type="button" class="btn-secundario" id="btnVerPDFAdmin" onclick="verPDFParteAdmin('+Number(p.id)+')">📄 Ver / descargar PDF</button><button type="submit" class="btn-principal" id="btnGuardarAdminParte">Guardar todos los cambios</button></div></form>'
  iniciarSelectorAsistenciaAdmin();;
}
function iniciarSelectorAsistenciaAdmin() {
  const buscar = document.getElementById('apd_buscar_personal');
  const resultados = document.getElementById('apd_resultados_personal');
  if (!buscar || !resultados) return;
  const directorio = Array.isArray(DB?.directorio?.todos) ? DB.directorio.todos : [];
  const render = () => {
    const q = buscar.value.trim().toLocaleLowerCase('es');
    const coincidencias = directorio.filter(p =>
      String(p.clave || '').toLocaleLowerCase('es').includes(q) ||
      String(p.nombre || '').toLocaleLowerCase('es').includes(q)
    ).sort((a,b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'));
    if (!directorio.length) { resultados.innerHTML = '<p class="nota" style="padding:10px;">No se pudo cargar el directorio. Vuelve al menú y abre nuevamente Administración.</p>'; return; }
    if (!coincidencias.length) { resultados.innerHTML = '<p class="nota" style="padding:10px;">No hay coincidencias.</p>'; return; }
    resultados.innerHTML = coincidencias.map(p =>
      '<button type="button" data-clave="' + escapeHtml(String(p.clave || '')) +
      '" style="display:flex;width:100%;text-align:left;justify-content:space-between;gap:10px;padding:9px 10px;border:0;border-bottom:1px solid var(--color-borde);background:var(--color-tarjeta);color:var(--color-texto);cursor:pointer;">' +
      '<span>' + escapeHtml(String(p.nombre || 'Sin nombre')) + '</span><strong>' + escapeHtml(String(p.clave || 'Sin clave')) + '</strong></button>'
    ).join('');
    resultados.querySelectorAll('button[data-clave]').forEach(btn => btn.addEventListener('click', () => {
      const clave = btn.dataset.clave;
      const persona = directorio.find(p => String(p.clave || '') === clave);
      if (!persona) return;
      const categoria = document.getElementById('apd_categoria_nueva').value;
      const textarea = document.getElementById('apd_asistencia');
      const lineas = String(textarea.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const yaExiste = lineas.some(linea => {
        const partes = linea.split('|').map(s => s.trim());
        return partes[0] === clave && (partes[2] || 'activos').toLowerCase() === categoria;
      });
      if (yaExiste) {
        const msg = document.getElementById('adminParteMensaje');
        if (msg) { msg.textContent = 'Esa persona ya está agregada en la categoría seleccionada.'; msg.className = 'mensaje mensaje-error'; }
        return;
      }
      lineas.push([clave, String(persona.nombre || '').replace(/[|\r\n]/g, ' '), categoria].join(' | '));
      textarea.value = lineas.join('\n');
      const msg = document.getElementById('adminParteMensaje');
      if (msg) { msg.textContent = 'Persona agregada a ' + categoria + '. Recuerda guardar los cambios del parte.'; msg.className = 'mensaje mensaje-ok'; }
    }));
  };
  buscar.addEventListener('input', render);
  render();
}
function cerrarEditorParteAdmin() { const m=document.getElementById('modalAdminParte'); if(m)m.classList.add('oculto'); }
function parsearLineasAdmin(texto,tipo) {
  return String(texto||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map((linea,i)=>{
    const c=linea.split('|').map(v=>v.trim());
    if(tipo==='unidad') {
      const unidad=(c[0]||'').toUpperCase(), bomba=(c[4]||'no').toLowerCase();
      if(!['B-2','HX-2','H-2'].includes(unidad)) throw new Error('Unidad inválida en línea '+(i+1)+'. Usa B-2, HX-2 o H-2.');
      if(!['si','sí','no','true','false','1','0',''].includes(bomba)) throw new Error('Bomba interna inválida en línea '+(i+1)+'.');
      return {unidad,conductor:c[1]||null,km_salida:c[2]||null,km_regreso:c[3]||null,bomba_interna:['si','sí','true','1'].includes(bomba),material_menor:c.slice(5).join(' | ')||null};
    }
    const categoria=(c[2]||'activos').toLowerCase();
    if(!c[1]) throw new Error('Falta el nombre en la línea '+(i+1)+'.');
    if(!['activos','honorarios','confederados','aspirantes'].includes(categoria)) throw new Error('Categoría inválida en la línea '+(i+1)+'.');
    return {clave:c[0]||null,nombre:c[1],categoria};
  });
}
async function guardarParteAdmin(evento,id) {
  evento.preventDefault();
  const boton=document.getElementById('btnGuardarAdminParte'),msg=document.getElementById('adminParteMensaje');
  const mensaje=t=>{if(msg)msg.textContent=t;};
  let unidades,asistencia;
  try {unidades=parsearLineasAdmin(val('apd_unidades'),'unidad');asistencia=parsearLineasAdmin(val('apd_asistencia'),'asistencia');}
  catch(err){mensaje(err.message);msg.className='mensaje mensaje-error';return false;}
  const leer=k=>{const e=document.getElementById('apd_'+k);return e?e.value.trim():'';};
  const req=['codigo','reportado_por','reportado_por_nombre','fecha_inicio','hora_inicio','hora_termino','hora_cierre','mando_cbpm','mando_compania','tipo_acto','direccion','ciudad'];
  const faltan=req.filter(k=>!leer(k));if(faltan.length){mensaje('Completa los campos obligatorios: '+faltan.join(', '));msg.className='mensaje mensaje-error';return false;}
  const lista=t=>t.split(',').map(s=>s.trim()).filter(Boolean);
  const parte={codigo:leer('codigo'),anio:Number(leer('anio')),numero:Number(leer('numero')),es_prueba:document.getElementById('apd_es_prueba').checked,reportado_por:leer('reportado_por'),reportado_por_nombre:leer('reportado_por_nombre'),fecha_inicio:leer('fecha_inicio'),hora_inicio:leer('hora_inicio'),hora_termino:leer('hora_termino'),hora_cierre:leer('hora_cierre'),mando_cbpm:leer('mando_cbpm'),mando_compania:leer('mando_compania'),maquinas_concurrentes:leer('maquinas_concurrentes')||null,tipo_acto:leer('tipo_acto'),direccion:leer('direccion'),ciudad:leer('ciudad'),propietario_rut:leer('propietario_rut')||null,encargado_rut:leer('encargado_rut')||null,contacto:leer('contacto')||null,observaciones_antecedentes:leer('observaciones_antecedentes')||null,material_mayor:lista(leer('material_mayor')),bomba_interna:lista(leer('bomba_interna')),observaciones_material_mayor:leer('observaciones_material_mayor')||null};
  if(!Number.isInteger(parte.anio)||!Number.isInteger(parte.numero)||parte.anio<2000||parte.numero<1){mensaje('El año debe ser válido y el número correlativo mayor que cero.');msg.className='mensaje mensaje-error';return false;}
  boton.disabled=true;boton.textContent='Guardando…';
  try {const {error}=await cliente.rpc('pd_admin_guardar_parte',{p_token:SESION.token,p_id:id,p_datos:{parte,unidades,asistencia}});if(error)throw new Error(error.message);mensaje('Parte actualizado correctamente.');msg.className='mensaje mensaje-ok';await cargarAdminEmergencias();setTimeout(cerrarEditorParteAdmin,500);}
  catch(err){mensaje('No se pudo guardar: '+(err.message||err));msg.className='mensaje mensaje-error';}
  finally{boton.disabled=false;boton.textContent='Guardar todos los cambios';}
  return false;
}
async function eliminarParteAdmin(id) {
  if (!SESION || SESION.permisos !== 'Administrador de sistema') return;
  const {data: ficha, error: errorFicha} = await cliente.rpc('pd_admin_obtener_parte',{p_token:SESION.token,p_id:Number(id)});
  if(errorFicha || !ficha?.parte) { mostrarAvisoEliminarParte('No se pudo verificar el parte antes de eliminarlo.'); return; }
  const codigo = ficha.parte.codigo || ('Parte #' + id);
  const overlay=document.createElement('div');
  overlay.style.cssText='position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,.58);display:grid;place-items:center;padding:20px;';
  const dialog=document.createElement('div');
  dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  dialog.style.cssText='width:min(460px,100%);background:var(--color-tarjeta,#fff);color:var(--color-texto,#172033);border:1px solid var(--color-borde,#d7dce5);border-radius:14px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,.28);';
  const h=document.createElement('h3');h.textContent='Eliminar '+codigo;
  const p=document.createElement('p');p.textContent='Se eliminará definitivamente el parte y sus unidades, asistencia y guardias asociadas. La operación se sincronizará con Google Sheets mediante el webhook.';
  const warn=document.createElement('p');warn.className='nota';warn.textContent='Esta acción no se puede deshacer.';
  const actions=document.createElement('div');actions.style.cssText='display:flex;justify-content:flex-end;gap:10px;margin-top:22px;flex-wrap:wrap;';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='btn-secundario';cancel.textContent='Cancelar';
  const remove=document.createElement('button');remove.type='button';remove.className='btn-principal';remove.style.cssText='background:#b42318;border-color:#b42318;';remove.textContent='Eliminar definitivamente';
  actions.append(cancel,remove);dialog.append(h,p,warn,actions);overlay.append(dialog);document.body.append(overlay);
  const close=()=>{document.removeEventListener('keydown',keyHandler);overlay.remove();};
  const keyHandler=e=>{if(e.key==='Escape')close();};
  cancel.addEventListener('click',close);overlay.addEventListener('click',e=>{if(e.target===overlay)close();});document.addEventListener('keydown',keyHandler);
  remove.addEventListener('click',async()=>{
    remove.disabled=true;cancel.disabled=true;remove.textContent='Eliminando…';
    try{
      const {data,error}=await cliente.rpc('pd_admin_eliminar_parte',{p_token:SESION.token,p_id:Number(id)});
      if(error)throw new Error(error.message);
      if(!data||data.ok!==true)throw new Error('La base de datos no confirmó la eliminación.');
      close();await cargarAdminEmergencias();
      mostrarAvisoEliminarParte(codigo+' eliminado de Supabase. El evento DELETE fue enviado al webhook.');
    }catch(err){
      remove.disabled=false;cancel.disabled=false;remove.textContent='Eliminar definitivamente';
      const e=document.createElement('p');e.className='mensaje mensaje-error';e.textContent='No se pudo eliminar: '+(err.message||String(err));dialog.insertBefore(e,actions);
    }
  });
}
function mostrarAvisoEliminarParte(mensaje){
  const n=document.createElement('div');n.setAttribute('role','status');
  n.style.cssText='position:fixed;right:20px;bottom:20px;z-index:10060;max-width:min(440px,calc(100vw - 40px));padding:14px 18px;border-radius:10px;background:var(--color-tarjeta,#fff);color:var(--color-texto,#172033);border:1px solid var(--color-borde,#d7dce5);box-shadow:0 8px 30px rgba(0,0,0,.18);';
  n.textContent=mensaje;document.body.append(n);window.setTimeout(()=>n.remove(),6500);
}

async function marcarPruebaAdmin(id,valor) {
  const {error}=await cliente.rpc('pd_admin_marcar_prueba',{p_token:SESION.token,p_id:id,p_valor:valor});
  if(error){alert(error.message);return;} cargarAdminEmergencias();
}


async function regenerarPDFParteAdmin(id, opts) {
  opts = opts || {};
  const codigo = document.querySelector('#modalAdminParte .admin-editor-cabecera h2')?.textContent?.replace(/^Editar\s*/, '') || ('Parte #' + id);
  if (!SESION || !SESION.token || !cliente) {
    alert('La sesión no está disponible. Vuelve a iniciar sesión.');
    return;
  }
  if (!opts.sinConfirmar && !confirm('¿Regenerar el PDF de ' + codigo + '? Se utilizarán los datos guardados en la base de datos. Guarda primero cualquier cambio pendiente en el editor.')) return;
  const boton = opts.boton || document.getElementById('btnRegenerarPDFAdmin');
  const textoBoton = boton ? boton.textContent : '';
  const msg = document.getElementById('adminParteMensaje');
  const setMensajeEditor = (texto, ok) => {
    if (!msg) return;
    msg.textContent = texto;
    msg.className = ok ? 'mensaje mensaje-ok' : 'mensaje mensaje-error';
  };
  const setMensaje = opts.mensaje || setMensajeEditor;
  if (boton) { boton.disabled = true; boton.textContent = 'Generando PDF…'; }
  try {
    const { data: payload, error: errorPayload } = await cliente.rpc('pd_payload_pdf', { p_token: SESION.token, p_id: id });
    if (errorPayload) throw new Error('No se pudieron preparar los datos del PDF: ' + errorPayload.message);
    if (!CONFIG || !CONFIG.APPS_SCRIPT_URL || !CONFIG.APPS_SCRIPT_SECRET) throw new Error('Falta la configuración del generador de PDF.');
    const respuesta = await fetch(CONFIG.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secreto: CONFIG.APPS_SCRIPT_SECRET, payload })
    });
    let resultado;
    try { resultado = await respuesta.json(); }
    catch (_) { throw new Error('El generador de PDF devolvió una respuesta no válida (HTTP ' + respuesta.status + ').'); }
    if (!respuesta.ok || !resultado || !resultado.ok) throw new Error((resultado && resultado.error) || ('El generador de PDF respondió HTTP ' + respuesta.status + '.'));
    if (!resultado.pdfUrl) throw new Error('El generador respondió sin enlace al PDF (no se guardó en Drive). Respuesta: ' + JSON.stringify(resultado).slice(0, 300));
    const { error: errorActualizar } = await cliente.rpc('pd_actualizar_pdf', {
      p_token: SESION.token, p_id: id, p_estado: 'ok',
      p_slides_url: resultado.slidesUrl || null, p_pdf_url: resultado.pdfUrl || null, p_error: null
    });
    if (errorActualizar) throw new Error('El PDF se generó, pero no se pudo actualizar su estado en el sistema: ' + errorActualizar.message);
    setMensaje('PDF regenerado correctamente para ' + codigo + '.', true);
    const docs = document.querySelector('#modalAdminParte .admin-metadatos');
    if (docs) {
      const cajas = Array.from(docs.querySelectorAll('.admin-campos-grid > div'));
      const estado = cajas.find(el => el.querySelector('.nota')?.textContent?.trim() === 'Estado PDF');
      if (estado) estado.innerHTML = '<span class="nota">Estado PDF</span><strong>ok</strong>';
      const pdfBox = cajas.find(el => el.querySelector('.nota')?.textContent?.trim() === 'PDF');
      if (pdfBox) pdfBox.innerHTML = '<span class="nota">PDF</span>' + (resultado.pdfUrl ? '<a href="' + escapeHtml(resultado.pdfUrl) + '" target="_blank" rel="noopener noreferrer">Abrir PDF</a>' : 'Sin archivo');
      const slidesBox = cajas.find(el => el.querySelector('.nota')?.textContent?.trim() === 'Presentación');
      if (slidesBox) slidesBox.innerHTML = '<span class="nota">Presentación</span>' + (resultado.slidesUrl ? '<a href="' + escapeHtml(resultado.slidesUrl) + '" target="_blank" rel="noopener noreferrer">Abrir presentación</a>' : 'Sin archivo');
    }
    await cargarAdminEmergencias();
  } catch (err) {
    setMensaje('No se pudo regenerar el PDF: ' + String((err && err.message) || err), false);
    console.error('Error al regenerar PDF desde administración:', err);
  } finally {
    if (boton) { boton.disabled = false; boton.textContent = textoBoton; }
  }
}


// ───────── Parte en PDF generado en el navegador: ver en pantalla, descargar y copia en Drive ─────────
const PZ_PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
let PZ_FONDOS_PARTE = null;

function pzCargarScript(src) {
  return new Promise((ok, fallo) => {
    const el = document.createElement('script'); el.src = src; el.onload = ok;
    el.onerror = () => fallo(new Error('No se pudo cargar ' + src + '. Revisa tu conexión a internet.'));
    document.head.appendChild(el);
  });
}
async function pzFondosParte() {
  if (PZ_FONDOS_PARTE) return PZ_FONDOS_PARTE;
  const cargar = async n => {
    const r = await fetch('parte-fondo-' + n + '.jpg?v=1');
    if (!r.ok) throw new Error('No se pudo cargar el formulario base del parte (HTTP ' + r.status + ').');
    return new Uint8Array(await r.arrayBuffer());
  };
  PZ_FONDOS_PARTE = await Promise.all([cargar(1), cargar(2)]);
  return PZ_FONDOS_PARTE;
}
// Dibuja cada hoja del PDF en un canvas del ancho disponible (funciona también en celulares, donde un <iframe> no muestra PDF).
async function pzDibujarPDF(contenedor, bytes) {
  if (!window.pdfjsLib) await pzCargarScript(PZ_PDFJS + 'pdf.min.js');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PZ_PDFJS + 'pdf.worker.min.js';
  const pdf = await window.pdfjsLib.getDocument({ data: bytes }).promise;
  contenedor.innerHTML = '';
  const ancho = Math.max(280, contenedor.clientWidth - 26);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  for (let n = 1; n <= pdf.numPages; n++) {
    const hoja = await pdf.getPage(n);
    const base = hoja.getViewport({ scale: 1 });
    const vp = hoja.getViewport({ scale: (ancho / base.width) * dpr });
    const canvas = document.createElement('canvas');
    canvas.className = 'pz-visor-hoja'; canvas.width = vp.width; canvas.height = vp.height;
    canvas.style.width = ancho + 'px'; canvas.style.height = (vp.height / dpr) + 'px';
    contenedor.appendChild(canvas);
    await hoja.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  }
}

async function verPDFParteAdmin(id, opts) {
  const soloLectura = !!(opts && opts.soloLectura) || !esAdminSistema();
  if (!SESION || !SESION.token || !cliente) { alert('La sesión no está disponible. Vuelve a iniciar sesión.'); return; }
  const previo = document.getElementById('pzVisorPDF'); if (previo) previo.remove();
  const visor = document.createElement('div');
  visor.id = 'pzVisorPDF'; visor.className = 'pz-visor';
  visor.innerHTML = '<div class="pz-visor-caja" role="dialog" aria-modal="true" aria-label="Parte en PDF">' +
    '<div class="pz-visor-cab"><div><strong id="pzVisorTitulo">Parte en PDF</strong><span class="nota">Se genera con los datos guardados del parte. Si cambiaste algo en el editor, guárdalo y vuelve a abrir esta vista.</span></div>' +
    '<button type="button" class="btn-icono" id="pzVisorCerrar" aria-label="Cerrar">✕</button></div>' +
    '<div class="pz-visor-cuerpo" id="pzVisorCuerpo"><p class="nota">Generando PDF…</p></div>' +
    '<p id="pzVisorMsg" class="mensaje" role="status"></p>' +
    '<div class="pz-visor-acc"><button type="button" class="btn-principal" id="pzVisorDescargar" disabled>⬇ Descargar PDF</button>' +
    '<button type="button" class="btn-secundario" id="pzVisorNueva" disabled>↗ Abrir en pestaña nueva</button>' +
    (soloLectura ? '' : '<button type="button" class="btn-secundario" id="pzVisorDrive" disabled>☁ Guardar copia en Drive</button>') + '</div></div>';
  document.body.appendChild(visor);

  const $ = sel => visor.querySelector(sel);
  const cuerpo = $('#pzVisorCuerpo'), msg = $('#pzVisorMsg');
  const setMsg = (texto, ok) => { msg.textContent = texto || ''; msg.className = texto ? (ok ? 'mensaje mensaje-ok' : 'mensaje mensaje-error') : 'mensaje'; };
  let urlBlob = null;
  const cerrar = () => { if (urlBlob) URL.revokeObjectURL(urlBlob); document.removeEventListener('keydown', alTeclear); visor.remove(); };
  const alTeclear = e => { if (e.key === 'Escape') cerrar(); };
  document.addEventListener('keydown', alTeclear);
  $('#pzVisorCerrar').onclick = cerrar;
  visor.addEventListener('mousedown', e => { if (e.target === visor) cerrar(); });

  try {
    const { data: payload, error } = await cliente.rpc('pd_payload_pdf', { p_token: SESION.token, p_id: id });
    if (error) throw new Error('No se pudieron preparar los datos del parte: ' + error.message);
    if (!window.PZParte) throw new Error('Falta el generador del parte (parte-pdf.js).');
    if (!(window.jspdf && window.jspdf.jsPDF)) await pzCargarScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js');
    const fondos = await pzFondosParte();
    const doc = window.PZParte.crearDocumento(window.jspdf.jsPDF, payload, fondos);
    const nombre = window.PZParte.nombreArchivo(payload);
    const buffer = doc.output('arraybuffer');
    const blob = new Blob([buffer], { type: 'application/pdf' });
    urlBlob = URL.createObjectURL(blob);
    $('#pzVisorTitulo').textContent = 'Parte ' + (payload.idParte || ('#' + id));

    try { await pzDibujarPDF(cuerpo, new Uint8Array(buffer.slice(0))); }
    catch (errVista) {
      console.warn('No se pudo dibujar la vista previa, se usa el visor del navegador:', errVista);
      cuerpo.innerHTML = '<iframe title="Parte en PDF" src="' + urlBlob + '"></iframe>';
    }

    $('#pzVisorDescargar').disabled = false;
    $('#pzVisorDescargar').onclick = () => {
      const a = document.createElement('a'); a.href = urlBlob; a.download = nombre;
      document.body.appendChild(a); a.click(); a.remove();
    };
    $('#pzVisorNueva').disabled = false;
    $('#pzVisorNueva').onclick = () => window.open(urlBlob, '_blank', 'noopener');
    if (!soloLectura) $('#pzVisorDrive').disabled = false;
    if (!soloLectura) $('#pzVisorDrive').onclick = () => regenerarPDFParteAdmin(id, { sinConfirmar: true, boton: $('#pzVisorDrive'), mensaje: setMsg });
  } catch (err) {
    cuerpo.innerHTML = '<p class="nota">No se pudo generar el PDF.</p>';
    setMsg(String((err && err.message) || err), false);
    console.error('Error al generar el PDF del parte:', err);
  }
}
