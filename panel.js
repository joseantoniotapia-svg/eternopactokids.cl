/* Eterno Pacto Kids · Panel de Control del súper administrador */
(function () {
  "use strict";
  const SB_URL = "https://izkqplqwxoszwqpzxwrb.supabase.co";
  const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml6a3FwbHF3eG9zendxcHp4d3JiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1MDU2MjMsImV4cCI6MjExMDA4MTYyM30.o9TizvJI1wvRRMRh-FfUDnw4bP8PT8m_jzQBath49YY";
  const CENTRAL = "00000000-0000-0000-0000-000000000001";
  const BUCKET = "archivos";
  const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const blobUrl = (id) => SB_URL + "/storage/v1/object/public/" + BUCKET + "/" + String(id || "").split("/").map(encodeURIComponent).join("/");
  const fmtFecha = (d) => d ? new Date(d).toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" }) : "–";
  const fmtFechaHora = (d) => d ? new Date(d).toLocaleString("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "nunca";
  const fmtMB = (b) => !b ? "" : b >= 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
  const nK = (o) => Object.keys(o || {}).length;
  const ROLN = { admin: "Administrador", maestro: "Maestro", familia: "Familia" };
  const PTS = { presente: 10, versiculo: 15, biblia: 5, tarea: 10 };
  const REGIONES = ["Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo", "Valparaíso", "Metropolitana", "O'Higgins", "Maule", "Ñuble", "Biobío", "La Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes"];
  const COLN = { clases: "Clases", cuentos: "Cuentos", materiales: "Recursos (niños y familias)", matprofes: "Recursos (solo maestros)", muro: "Muro", biblicos: "Personajes bíblicos", links: "Enlaces", contactos: "Contactos", premios: "Premios", compromisos: "Cartas", parabolas: "Parábolas", ninos: "Niños", asistencia: "Asistencia", bonos: "Puntos extra", libro: "Libro de clases", config: "Configuración" };
  const MODERABLES = ["muro", "materiales", "matprofes", "cuentos", "biblicos", "links", "contactos", "clases", "premios", "compromisos", "parabolas"];

  const D = { comunidades: [], usuarios: [], docs: [], familias: [], miembros: [], planes: [], excepciones: [], foros: [], mensajes: [], solicitudes: [] };
  const NIVN = { todos: "Todos los usuarios", miembros: "Miembros", equipo: "Maestros y admins", admins: "Solo administradores", super: "Solo súper admin" };
  const CENTRAL_COLS = [["cuentos", "Cuentos"], ["materiales", "Recursos (todos)"], ["matprofes", "Recursos (maestros)"], ["biblicos", "Personajes"], ["parabolas", "Museo"]];
  const ui = { tab: "resumen", com: null, buscar: "", bib: "cuentos", modCol: "", modCom: "", subida: null, matCol: "cuentos", foroCom: "" };
  let yo = null;

  let toastT;
  function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2800); }
  const err = (e) => toast("Error: " + ((e && (e.message || e.error_description)) || e));

  /* ---------- acceso ---------- */
  function gate(html) { $("#app").hidden = true; const g = $("#gate"); g.hidden = false; g.innerHTML = `<div class="card">${html}</div>`; }
  async function iniciar() {
    const { data } = await sb.auth.getSession();
    if (!data.session) {
      gate(`<h1>Panel de Control</h1><p class="muted">Ingresa con tu cuenta de súper administrador.</p>
      <form id="lf" class="form" style="grid-template-columns:1fr"><div class="field"><label for="le">Correo</label><input class="inp" id="le" type="email" autocomplete="email" required></div>
      <div class="field"><label for="lp">Contraseña</label><input class="inp" id="lp" type="password" autocomplete="current-password" required></div>
      <p id="lm" class="small" style="color:var(--rose)" hidden></p><button class="btn" type="submit">Ingresar</button></form><a class="small" href="/app">Volver a la app</a>`);
      $("#lf").addEventListener("submit", async (e) => {
        e.preventDefault();
        const { error } = await sb.auth.signInWithPassword({ email: $("#le").value.trim(), password: $("#lp").value });
        if (error) { const m = $("#lm"); m.textContent = "Correo o contraseña incorrectos."; m.hidden = false; return; }
        iniciar();
      });
      return;
    }
    yo = data.session.user;
    const { data: s, error } = await sb.rpc("soy_super");
    if (error || !s) {
      gate(`<h1>Acceso restringido</h1><p class="muted">Esta sección es solo para el súper administrador de Eterno Pacto Kids. Tu cuenta (${esc(yo.email)}) no tiene ese permiso.</p><a class="btn" href="/app">Volver a la app</a>`);
      return;
    }
    $("#gate").hidden = true; $("#app").hidden = false;
    $("#quien").textContent = yo.email;
    await cargar();
  }

  async function cargar() {
    $("#main").innerHTML = `<p class="muted">Cargando datos…</p>`;
    try {
      const [pl, ex, fo, me, so] = await Promise.all([
        sb.from("planes").select("*").order("orden"),
        sb.from("excepciones").select("*"),
        sb.from("foros").select("*").order("orden"),
        sb.from("mensajes").select("id,tema_id,autor,como,es_nino,texto,estado,reportes,creado,temas(titulo,foro_id)").or("estado.eq.pendiente,reportes.gt.0").order("creado", { ascending: false }).limit(300),
        sb.from("solicitudes").select("*").order("creado", { ascending: false }).limit(300)
      ]);
      D.solicitudes = (so && so.data) || [];
      D.planes = pl.data || []; D.excepciones = ex.data || []; D.foros = fo.data || []; D.mensajes = me.data || [];
      if (pl.error) console.warn("Falta ejecutar supabase/plataforma.sql:", pl.error.message);
      const [c, u, d, f, m] = await Promise.all([
        sb.from("comunidades").select("*").order("creado"),
        sb.rpc("super_usuarios"),
        sb.from("docs").select("comunidad_id,col,id,data,actualizado").limit(20000),
        sb.from("familias").select("user_id,data,actualizado"),
        sb.from("miembros").select("comunidad_id,user_id,rol,creado")
      ]);
      for (const r of [c, u, d, f, m]) if (r.error) throw r.error;
      D.comunidades = c.data || []; D.usuarios = u.data || []; D.docs = d.data || []; D.familias = f.data || []; D.miembros = m.data || [];
    } catch (e) { $("#main").innerHTML = `<div class="card"><h2>No se pudieron cargar los datos</h2><p>${esc(e.message || e)}</p><button class="btn" onclick="location.reload()">Reintentar</button></div>`; return; }
    render();
  }

  /* ---------- cálculos ---------- */
  const congregaciones = () => D.comunidades.filter((c) => c.id !== CENTRAL);
  const docsDe = (cid, col) => D.docs.filter((d) => d.comunidad_id === cid && (!col || d.col === col));
  /* "Recursos" reúne lo que antes era Material para niños (col materiales) y Material para profes (col matprofes):
     a quién va dirigido se guarda en su colección, y cada recurso puede tener varios archivos (data.archivos) */
  const RECURSOS = ["materiales", "matprofes"];
  const enBib = (x) => x.col === ui.bib || (ui.bib === "recursos" && RECURSOS.includes(x.col));
  const docBib = (id) => D.docs.find((x) => x.comunidad_id === CENTRAL && enBib(x) && x.id === id);
  const archivosRec = (d) => { const as = (d.archivos || []).filter((a) => a && a.asset); return as.length ? as : d.asset ? [{ nombre: d.titulo || "", archivo: d.archivo, asset: d.asset, tamano: d.tamano }] : []; };
  const conArchivos = (d, as) => { const x = { ...d, archivos: as }; const p = as[0]; if (p) { x.asset = p.asset; x.archivo = p.archivo; x.tamano = p.tamano; } else { delete x.asset; delete x.archivo; delete x.tamano; } return x; };
  const nombreCom = (cid) => cid === CENTRAL ? "Biblioteca central" : ((D.comunidades.find((c) => c.id === cid) || {}).nombre || "–");
  const usuario = (id) => D.usuarios.find((u) => u.user_id === id);
  function lectoresDe(fam) { const l = (fam && fam.data && fam.data.lectores) || {}; return Object.entries(l).map(([n, o]) => ({ nombre: n, rol: o.rol || "", cuentos: nK(o.cuentos), historias: nK(o.plan), capitulos: nK(o.leidos), actividades: nK(o.mats), insignias: nK(o.insignias), versiculos: (o.favs || []).length })); }
  const lecturasTot = (x) => x.cuentos + x.historias + x.capitulos + x.actividades;
  function statsNinos(cid) {
    const ninos = docsDe(cid, "ninos"); const asis = docsDe(cid, "asistencia"); const bonos = docsDe(cid, "bonos"); const libro = docsDe(cid, "libro");
    const cfg = docsDe(cid, "config").find((d) => d.id === "general"); const cr = (cfg && Array.isArray(cfg.data.criterios)) ? cfg.data.criterios : null;
    const pts = { ...PTS, material: 5, conducta: 5, participa: 5 }; if (cr) cr.forEach((c) => { pts[c.k] = Number(c.p) || 0; });
    return ninos.map((n) => {
      const r = { id: n.id, nombre: n.data.nombre || "–", apoderado: n.data.apoderado || "", familia: !!n.data.familia_uid, presente: 0, versiculo: 0, biblia: 0, tarea: 0, material: 0, conducta: 0, participa: 0, estrellas: 0, notas: [], obs: "" };
      asis.forEach((a) => Object.keys(pts).forEach((k) => { if (Array.isArray(a.data[k]) && a.data[k].includes(n.id)) { r[k] = (r[k] || 0) + 1; r.estrellas += pts[k]; } }));
      bonos.forEach((b) => { if (b.data.ninoId === n.id) r.estrellas += Number(b.data.pts) || 0; });
      libro.slice().sort((a, b) => (a.actualizado < b.actualizado ? 1 : -1)).forEach((l) => {
        const nt = l.data.notas && l.data.notas[n.id]; if (nt != null) r.notas.push(Number(nt));
        const o = l.data.obs && l.data.obs[n.id]; if (o && !r.obs) r.obs = o;
      });
      r.promedio = r.notas.length ? r.notas.reduce((a, b) => a + b, 0) / r.notas.length : null;
      return r;
    }).sort((a, b) => b.estrellas - a.estrellas);
  }
  const clasesConRegistro = (cid) => docsDe(cid, "asistencia").length;
  function ultimaActividad(cid) { let m = null; docsDe(cid).forEach((d) => { if (!m || d.actualizado > m) m = d.actualizado; }); return m; }
  const miembrosDe = (cid) => D.miembros.filter((m) => m.comunidad_id === cid);
  const familiasDe = (cid) => { const ids = new Set(miembrosDe(cid).map((m) => m.user_id)); return D.familias.filter((f) => ids.has(f.user_id)); };
  const planOrden = (id) => ((D.planes.find((p) => p.id === (id || "gratis")) || {}).orden) || 0;
  const planNombre = (id) => (D.planes.find((p) => p.id === (id || "gratis")) || {}).nombre || "Inicial";
  const excepcion = (cid, col, id) => D.excepciones.find((e) => e.comunidad_id === cid && e.col === col && e.doc_id === id);
  const hoyCL = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const vencido = (c) => !!(c.plan_hasta && c.plan_hasta < hoyCL());
  function liberado(c, d) {
    const e = excepcion(c.id, d.col, d.id);
    if (e && (!e.desde || e.desde <= hoyCL())) return e.liberado;
    return planOrden(d.data.plan) <= (vencido(c) ? 0 : planOrden(c.plan_id)) && (!d.data.libera_desde || d.data.libera_desde <= hoyCL());
  }
  const planSelect = (attrs, val) => `<select class="inp" ${attrs}>${(D.planes.length ? D.planes : [{ id: "gratis", nombre: "Inicial" }]).map((p) => `<option value="${esc(p.id)}" ${p.id === (val || "gratis") ? "selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select>`;
  const semana = (d) => { const t = new Date(d); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return t; };

  /* ---------- vistas ---------- */
  const TABS = [["resumen", "Resumen"], ["congregaciones", "Congregaciones"], ["usuarios", "Usuarios"], ["biblioteca", "Biblioteca central"], ["permisos", "Permisos"], ["premium", "⭐ Premium"], ["foros", "Foros"], ["moderacion", "Moderación"]];
  function render() {
    const cnt = { congregaciones: congregaciones().length, usuarios: D.usuarios.length, biblioteca: docsDe(CENTRAL).length, foros: D.mensajes.filter((m) => m.estado === "pendiente" || m.reportes > 0).length || null, permisos: D.solicitudes.filter((x) => x.estado === "pendiente").length || null };
    $("#nav").innerHTML = TABS.map(([k, n]) => `<button data-tab="${k}" ${ui.tab === k ? 'aria-current="page"' : ""}><span>${n}</span>${cnt[k] != null ? `<span class="cnt">${cnt[k]}</span>` : ""}</button>`).join("");
    const v = { resumen: vResumen, congregaciones: vCongregaciones, usuarios: vUsuarios, biblioteca: vBiblioteca, permisos: vPermisos, premium: vPremiumAdm, foros: vForos, moderacion: vModeracion }[ui.tab];
    $("#main").innerHTML = v();
  }

  function vResumen() {
    const coms = congregaciones();
    const lects = D.familias.flatMap((f) => lectoresDe(f));
    const totLect = lects.reduce((a, l) => a + lecturasTot(l), 0);
    const totIns = lects.reduce((a, l) => a + l.insignias, 0);
    const ninos = D.docs.filter((d) => d.col === "ninos" && d.comunidad_id !== CENTRAL).length;
    const k = [
      ["Usuarios registrados", D.usuarios.length], ["Congregaciones", coms.length], ["Niños inscritos", ninos],
      ["Perfiles familiares", lects.length], ["Lecturas registradas", totLect], ["Insignias ganadas", totIns],
      ["Clases creadas", D.docs.filter((d) => d.col === "clases").length], ["Cuentos disponibles", D.docs.filter((d) => d.col === "cuentos").length]
    ];
    // usuarios nuevos por semana (12 semanas)
    const hoy = semana(new Date()); const weeks = [];
    for (let i = 11; i >= 0; i--) { const w = new Date(hoy); w.setDate(w.getDate() - 7 * i); weeks.push({ w, n: 0 }); }
    D.usuarios.forEach((u) => { const s = semana(u.creado).getTime(); const x = weeks.find((y) => y.w.getTime() === s); if (x) x.n++; });
    const maxW = Math.max(1, ...weeks.map((x) => x.n));
    // distribución geográfica
    const porRegion = {}; const porPais = {};
    coms.forEach((c) => {
      const r = c.region || "Sin región"; const p = c.pais || "Sin país"; const mi = miembrosDe(c.id).length;
      porRegion[r] = porRegion[r] || { c: 0, u: 0 }; porRegion[r].c++; porRegion[r].u += mi;
      porPais[p] = porPais[p] || { c: 0, u: 0 }; porPais[p].c++; porPais[p].u += mi;
    });
    const barras = (obj) => { const arr = Object.entries(obj).sort((a, b) => b[1].u - a[1].u || b[1].c - a[1].c); const mx = Math.max(1, ...arr.map((x) => x[1].u));
      return arr.length ? `<div class="bars">${arr.map(([n, v]) => `<div class="bar" title="${esc(n)}: ${v.c} congregaciones, ${v.u} usuarios"><span class="lbl">${esc(n)}</span><span class="track"><span class="fill" style="width:${(v.u / mx) * 100}%;display:block"></span></span><span class="n">${v.u}</span></div>`).join("")}</div><p class="muted small">Usuarios por ${obj === porPais ? "país" : "región"} según la ubicación de su congregación.</p>` : `<p class="empty">Aún no hay congregaciones.</p>`; };
    // cuentos más leídos (lecturas registradas por los perfiles de las familias)
    const lecturas = {}; let versos = 0, quizzes = 0;
    D.familias.forEach((f) => Object.values((f.data && f.data.lectores) || {}).forEach((o) => {
      Object.keys((o && o.cuentos) || {}).forEach((id) => { lecturas[id] = (lecturas[id] || 0) + 1; });
      versos += Object.keys((o && o.versos) || {}).length; quizzes += Object.keys((o && o.quiz) || {}).length;
    }));
    const tituloCuento = (id) => { const cid = id.replace(/^c_/, ""); const d = D.docs.find((x) => x.col === "cuentos" && x.id === cid && (id.startsWith("c_") ? x.comunidad_id === CENTRAL : true)); return d ? `${d.data.numero != null ? d.data.numero + ". " : ""}${d.data.titulo || ""}` : id; };
    const top = Object.entries(lecturas).sort((a, b) => b[1] - a[1]).slice(0, 10); const maxT = Math.max(1, ...top.map((x) => x[1]));
    const hace30 = new Date(Date.now() - 30 * 864e5).toISOString();
    const actividad = coms.map((c) => { const ult = [ultimaActividad(c.id), ...miembrosDe(c.id).map((m) => (usuario(m.user_id) || {}).ultimo_ingreso)].filter(Boolean).sort().pop() || null;
      const activos = miembrosDe(c.id).filter((m) => ((usuario(m.user_id) || {}).ultimo_ingreso || "") >= hace30).length; return { c, ult, activos }; })
      .sort((a, b) => (a.ult || "") < (b.ult || "") ? 1 : -1);
    k.push(["Versículos practicados", versos], ["Cuestionarios respondidos", quizzes]);
    const extra = `<section class="card"><h2>Cuentos más leídos</h2>${top.length ? `<div class="bars">${top.map(([id, n]) => `<div class="bar"><span class="lbl">${esc(tituloCuento(id))}</span><span class="track"><span class="fill" style="width:${(n / maxT) * 100}%;display:block"></span></span><span class="n">${n}</span></div>`).join("")}</div>` : `<p class="empty">Aún no hay lecturas registradas.</p>`}</section>
      <section class="card"><h2>Actividad de las congregaciones</h2>${actividad.length ? `<div class="tbl"><table><thead><tr><th>Congregación</th><th class="num">Activos (30 días)</th><th>Último movimiento</th><th></th></tr></thead><tbody>${actividad.map((x) => `<tr><td>${esc(x.c.nombre)}</td><td class="num">${x.activos} / ${miembrosDe(x.c.id).length}</td><td class="small">${fmtFechaHora(x.ult)}</td><td>${!x.ult || x.ult < hace30 ? '<span class="pill bad">Inactiva</span>' : '<span class="pill ok">Activa</span>'}</td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">Sin congregaciones.</p>`}</section>`;
    const recientes = D.docs.filter((d) => d.comunidad_id !== CENTRAL && MODERABLES.includes(d.col)).sort((a, b) => (a.actualizado < b.actualizado ? 1 : -1)).slice(0, 8);
    return `<div class="head"><div><p class="eyebrow">Súper administrador</p><h1>Resumen general</h1></div><span class="muted small">Datos al ${fmtFechaHora(new Date())}</span></div>
    <div class="kpis">${k.map(([n, v]) => `<div class="kpi"><b>${v.toLocaleString("es-CL")}</b><span>${n}</span></div>`).join("")}</div>
    <div class="grid">
      <section class="card"><h2>Nuevos usuarios por semana</h2><div class="cols" role="img" aria-label="Nuevos usuarios en las últimas 12 semanas">${weeks.map((x, i) => `<div class="c" tabindex="0"><span class="tip">Semana del ${x.w.toLocaleDateString("es-CL", { day: "numeric", month: "short" })}: ${x.n}</span><i class="${x.n ? "" : "zero"}" style="height:${x.n ? Math.max(4, (x.n / maxW) * 100) : 2}%"></i>${i % 2 === 1 ? `<span>${x.w.toLocaleDateString("es-CL", { day: "numeric", month: "short" })}</span>` : ""}</div>`).join("")}</div><p class="muted small">Últimas 12 semanas · máximo ${maxW} en una semana.</p></section>
      ${extra}
      <section class="card"><h2>Distribución por región</h2>${barras(porRegion)}</section>
      <section class="card"><h2>Distribución por país</h2>${barras(porPais)}</section>
      <section class="card"><h2>Actividad reciente</h2>${recientes.length ? `<div class="tbl"><table><tbody>${recientes.map((d) => `<tr><td>${esc(resumenDoc(d))}<div class="muted small">${esc(COLN[d.col] || d.col)} · ${esc(nombreCom(d.comunidad_id))}</div></td><td class="num small muted">${fmtFechaHora(d.actualizado)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">Sin actividad todavía.</p>`}</section>
    </div>`;
  }
  function resumenDoc(d) { const x = d.data || {}; return x.titulo || x.nombre || (x.texto ? String(x.texto).slice(0, 90) : "") || x.motivo || d.id; }

  function vCongregaciones() {
    if (ui.com) { const c = D.comunidades.find((x) => x.id === ui.com); if (c) return vCongregacion(c); ui.com = null; }
    const q = ui.buscar.toLowerCase();
    const coms = congregaciones().filter((c) => !q || [c.nombre, c.ciudad, c.region, c.pais, c.codigo].join(" ").toLowerCase().includes(q));
    return `<div class="head"><div><p class="eyebrow">Súper administrador</p><h1>Congregaciones</h1></div><input class="search" id="buscar" type="search" placeholder="Buscar por nombre, ciudad o código" value="${esc(ui.buscar)}" aria-label="Buscar congregación"></div>
    ${coms.length ? `<div class="tbl"><table><thead><tr><th>Congregación</th><th>Ubicación</th><th class="num">Miembros</th><th class="num">Niños</th><th class="num">Clases</th><th class="num">Cuentos</th><th>Permiso</th><th>Última actividad</th></tr></thead><tbody>
    ${coms.map((c) => `<tr class="click" data-com="${esc(c.id)}" tabindex="0"><td><b>${esc(c.nombre)}</b><div class="muted small">Código <span class="code">${esc(c.codigo)}</span> · desde ${fmtFecha(c.creado)}</div></td><td>${esc([c.ciudad, c.region, c.pais].filter(Boolean).join(", ") || "Sin ubicación")}</td><td class="num">${miembrosDe(c.id).length}</td><td class="num">${docsDe(c.id, "ninos").length}</td><td class="num">${docsDe(c.id, "clases").length}</td><td class="num">${docsDe(c.id, "cuentos").length}</td><td><span class="pill ${c.plan_id && c.plan_id !== "gratis" ? "acc" : ""}">${esc(planNombre(c.plan_id))}</span></td><td class="small">${fmtFechaHora(ultimaActividad(c.id))}</td></tr>`).join("")}
    </tbody></table></div>` : `<p class="empty">${q ? "Ninguna congregación coincide." : "Aún no hay congregaciones."}</p>`}`;
  }

  function vCongregacion(c) {
    const mi = miembrosDe(c.id).map((m) => ({ ...m, u: usuario(m.user_id) || {} })).sort((a, b) => a.rol.localeCompare(b.rol));
    const ninos = statsNinos(c.id); const regs = clasesConRegistro(c.id);
    const fams = familiasDe(c.id);
    const cont = {}; docsDe(c.id).forEach((d) => (cont[d.col] = (cont[d.col] || 0) + 1));
    return `<button class="back" data-act="volverCom">‹ Todas las congregaciones</button>
    <div class="head"><div><p class="eyebrow">Congregación</p><h1>${esc(c.nombre)}</h1><p class="muted small">Código <span class="code">${esc(c.codigo)}</span> · creada el ${fmtFecha(c.creado)}</p></div>
    <div class="row"><a class="btn" href="/?com=${esc(c.id)}" target="_blank" rel="noopener">Abrir en la app como administrador ↗</a></div></div>
    <section class="card"><h2>Datos y ubicación</h2><form class="form" id="fCom">
      <div class="field"><label for="cNom">Nombre</label><input class="inp" id="cNom" value="${esc(c.nombre)}" maxlength="80" required></div>
      <div class="field"><label for="cCiu">Ciudad o comuna</label><input class="inp" id="cCiu" value="${esc(c.ciudad || "")}"></div>
      <div class="field"><label for="cReg">Región</label><input class="inp" id="cReg" list="regiones" value="${esc(c.region || "")}"><datalist id="regiones">${REGIONES.map((r) => `<option value="${esc(r)}">`).join("")}</datalist></div>
      <div class="field"><label for="cPai">País</label><input class="inp" id="cPai" value="${esc(c.pais || "")}"></div>
      <div class="field" style="justify-content:flex-end"><button class="btn" type="submit">Guardar cambios</button></div></form></section>
    ${vPlanCom(c)}
    <section class="card"><div class="row between"><h2>Miembros (${mi.length})</h2><form id="fAdd" class="row"><input class="inp" id="addEmail" type="email" placeholder="correo de un usuario registrado" aria-label="Correo del usuario a agregar"><select class="inp" id="addRol" aria-label="Rol">${["familia", "maestro", "admin"].map((r) => `<option value="${r}">${ROLN[r]}</option>`).join("")}</select><button class="btn sm" type="submit">Agregar</button></form></div>
      ${mi.length ? `<div class="tbl"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Último ingreso</th><th></th></tr></thead><tbody>${mi.map((m) => `<tr><td>${esc(m.u.nombre || "Sin nombre")}${m.u.suspendido ? ' <span class="pill bad">Suspendido</span>' : ""}</td><td>${esc(m.u.email || "")}</td>
      <td><select class="inp" data-rol="${esc(m.user_id)}" aria-label="Rol de ${esc(m.u.nombre || "")}">${["familia", "maestro", "admin"].map((r) => `<option value="${r}" ${r === m.rol ? "selected" : ""}>${ROLN[r]}</option>`).join("")}</select></td>
      <td class="small">${fmtFechaHora(m.u.ultimo_ingreso)}</td><td><button class="btn danger sm" data-quitar="${esc(m.user_id)}">Quitar</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">Sin miembros.</p>`}</section>
    <section class="card"><h2>Niños (${ninos.length}) · ${regs} domingos con registro</h2>
      ${ninos.length ? `<div class="tbl"><table><thead><tr><th>Niño/a</th><th>Apoderado</th><th class="num">Asistencias</th><th class="num">Versículos</th><th class="num">Biblia</th><th class="num">Tareas</th><th class="num">Material</th><th class="num">Conducta</th><th class="num">Particip.</th><th class="num">Puntos</th><th class="num">Promedio</th><th>Última observación</th></tr></thead><tbody>
      ${ninos.map((n) => `<tr><td><b>${esc(n.nombre)}</b>${n.familia ? ' <span title="Vinculado a su familia">👪</span>' : ""}</td><td>${esc(n.apoderado)}</td><td class="num">${n.presente}${regs ? `<span class="muted small"> / ${regs}</span>` : ""}</td><td class="num">${n.versiculo}</td><td class="num">${n.biblia}</td><td class="num">${n.tarea}</td><td class="num">${n.material}</td><td class="num">${n.conducta}</td><td class="num">${n.participa}</td><td class="num"><b>${n.estrellas}</b></td><td class="num">${n.promedio != null ? `<span class="pill ${n.promedio < 4 ? "bad" : "ok"}">${n.promedio.toFixed(1).replace(".", ",")}</span>` : "–"}</td><td class="small">${esc(n.obs)}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="empty">Esta congregación aún no inscribe niños.</p>`}</section>
    <section class="card"><h2>Lectura en familia</h2>
      ${fams.length ? `<div class="tbl"><table><thead><tr><th>Cuenta</th><th>Perfil</th><th class="num">Cuentos</th><th class="num">Historias</th><th class="num">Capítulos</th><th class="num">Actividades</th><th class="num">Versículos</th><th class="num">Insignias</th></tr></thead><tbody>
      ${fams.flatMap((f) => { const u = usuario(f.user_id) || {}; return lectoresDe(f).map((l) => `<tr><td class="small">${esc(u.nombre || u.email || "")}</td><td><b>${esc(l.nombre)}</b> <span class="muted small">${esc(l.rol)}</span></td><td class="num">${l.cuentos}</td><td class="num">${l.historias}</td><td class="num">${l.capitulos}</td><td class="num">${l.actividades}</td><td class="num">${l.versiculos}</td><td class="num">${l.insignias}</td></tr>`); }).join("")}
      </tbody></table></div>` : `<p class="empty">Ninguna familia de esta congregación ha creado perfiles de lectura todavía.</p>`}</section>
    <section class="card"><h2>Contenido</h2><div class="row">${Object.entries(cont).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="pill acc">${esc(COLN[k] || k)}: ${v}</span>`).join("") || '<span class="muted">Sin contenido.</span>'}</div>
      <button class="btn line sm" style="align-self:flex-start" data-act="moderarCom" data-id="${esc(c.id)}">Revisar contenido en Moderación</button></section>
    <section class="card danger-zone"><h2>Eliminar congregación</h2><p class="small">Borra la congregación con todas sus clases, niños, notas y contenido. Los usuarios siguen existiendo. <b>No se puede deshacer.</b></p>
      <form class="row" id="fDel"><input class="inp" id="delNom" placeholder="Escribe el nombre exacto para confirmar" aria-label="Nombre de la congregación para confirmar" style="min-width:260px"><button class="btn danger" type="submit">Eliminar definitivamente</button></form></section>`;
  }

  function vPlanCom(c) {
    const items = docsDe(CENTRAL, ui.matCol).sort((a, b) => (a.data.numero || 0) - (b.data.numero || 0) || String(a.data.titulo || a.data.nombre || "").localeCompare(String(b.data.titulo || b.data.nombre || ""), "es"));
    const lib = items.filter((d) => liberado(c, d)).length;
    return `<section class="card"><div class="row between"><h2>Permiso y material liberado</h2><label class="row small">Permiso de la congregación ${planSelect(`id="planCom" aria-label="Plan de la congregación"`, c.plan_id)}</label></div>
      <p class="muted small">El permiso libera todo el material de la biblioteca central de ese nivel o menor. Con la columna "Acceso" haces excepciones para esta congregación: liberar algo de un plan superior o bloquear algo puntual. Lo bloqueado se ve en la app con un candado, pero no se puede abrir.</p>
      <div class="seg" role="group" aria-label="Tipo de material">${CENTRAL_COLS.map(([k, n]) => `<button aria-pressed="${ui.matCol === k}" data-matcol="${k}">${n} (${docsDe(CENTRAL, k).length})</button>`).join("")}</div>
      ${items.length ? `<p class="small"><b>${lib}</b> de ${items.length} liberados para esta congregación.</p><div class="tbl"><table><thead><tr><th></th><th>Material</th><th>Permiso del material</th><th>Acceso</th><th>Estado</th></tr></thead><tbody>
      ${items.map((d) => { const e = excepcion(c.id, d.col, d.id); const ok = liberado(c, d); return `<tr><td>${d.data.thumb ? `<img class="thumb" src="${esc(blobUrl(d.data.thumb))}" alt="" loading="lazy">` : ""}</td><td><b>${d.data.numero != null ? esc(d.data.numero) + ". " : ""}${esc(d.data.titulo || d.data.nombre || d.id)}</b></td><td>${esc(planNombre(d.data.plan))}</td>
        <td><select class="inp" data-exc="${esc(d.id)}" data-col="${esc(d.col)}" aria-label="Acceso"><option value="">Según el permiso</option><option value="1" ${e && e.liberado ? "selected" : ""}>Liberado siempre</option><option value="0" ${e && !e.liberado ? "selected" : ""}>Bloqueado siempre</option></select>${e ? `<div class="small muted" style="margin-top:4px">desde <input class="inp" type="date" data-excdesde="${esc(d.id)}" data-col="${esc(d.col)}" value="${esc(e.desde || "")}" aria-label="Aplicar desde"></div>` : ""}</td>
        <td>${ok ? '<span class="pill ok">Liberado</span>' : '<span class="pill warn">🔒 Bloqueado</span>'}</td></tr>`; }).join("")}</tbody></table></div>` : `<p class="empty">No hay material de este tipo en la biblioteca central.</p>`}</section>`;
  }

  /* ---------- Recursos Premium: códigos y familias ---------- */
  // Secciones de la Biblioteca (web y app). Se guardan en data.catPremium; los valores antiguos se traducen solos.
  const CAT_PREMIUM = [["clases", "📚 Clases"], ["juegos", "🎲 Juegos y Actividades"], ["cuentos", "📖 Cuentos"], ["familia", "👪 Para la Familia"], ["apoderados", "🧑‍🤝‍🧑 Apoderados"]];
  const catPremiumDef = (col) => col === "cuentos" ? "cuentos" : col === "materiales" ? "juegos" : "clases";
  const seccionDe = (col, cat) => { const v = { salon: "clases", otros: "" }[cat] ?? cat; return CAT_PREMIUM.some(([k]) => k === v) ? v : catPremiumDef(col); };
  const PREM = { lista: null, codigos: null, nuevo: null };
  async function cargarPremiumAdm() {
    const [l, c] = await Promise.all([sb.rpc("super_premium_lista"), sb.from("premium_codigos").select("*").order("creado", { ascending: false }).limit(60)]);
    PREM.lista = l.error ? { error: l.error.message } : l.data || []; PREM.codigos = c.data || []; render();
  }
  function vPremiumAdm() {
    if (!PREM.lista) { cargarPremiumAdm(); return `<div class="head"><h1>⭐ Recursos Premium</h1></div><p class="muted">Cargando…</p>`; }
    if (PREM.lista.error) return `<div class="head"><h1>⭐ Recursos Premium</h1></div><p class="empty">Falta instalar <b>supabase/premium.sql</b> (${esc(PREM.lista.error)}).</p>`;
    const hoy = new Date().toISOString().slice(0, 10);
    return `<div class="head"><div><p class="eyebrow">Acceso pagado</p><h1>⭐ Recursos Premium</h1></div></div>
    <p class="muted">Hay dos formas de dar Premium: <b>a una congregación completa</b> (en Congregaciones, permiso «Premium») o <b>a una familia</b>, con un código o directo por su correo. Cuando Flow te avise de un abono, crea un código de 30 días (mensual) o 365 días (anual) y envíaselo a esa familia.</p>
    <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">
    <section class="card"><h2>🎟️ Crear código Premium</h2><form class="form" id="fCodigo">
      <div class="field"><label for="cDias">Duración</label><select class="inp" id="cDias"><option value="30">Abono mensual · 30 días</option><option value="365">Abono anual · 365 días</option><option value="7">Prueba · 7 días</option></select></div>
      <div class="field"><label for="cNota">Nota (para ti)</label><input class="inp" id="cNota" placeholder="Familia Pérez · pago Flow 20/11"></div>
      <div class="field"><button class="btn" type="submit">Crear código</button></div></form>
      ${PREM.nuevo ? `<div class="note" style="margin-top:10px"><p>Código creado:</p><p style="font-size:1.6rem;font-weight:800;letter-spacing:.08em">${esc(PREM.nuevo)}</p><button class="btn line sm" data-act="copiarCodigo">📋 Copiar con mensaje</button></div>` : ""}</section>
    <section class="card"><h2>📧 Activar por correo</h2><form class="form" id="fPremCorreo">
      <div class="field"><label for="pEmail">Correo con el que la familia entra a la app</label><input class="inp" id="pEmail" type="email" required placeholder="familia@correo.cl"></div>
      <div class="field"><label for="pDias">Duración</label><select class="inp" id="pDias"><option value="30">30 días</option><option value="365">365 días</option></select></div>
      <div class="field"><button class="btn" type="submit">Activar Premium</button></div></form></section></div>
    <section class="card"><h2>Familias Premium</h2>${PREM.lista.length ? `<div class="tbl"><table><thead><tr><th>Correo</th><th>Hasta</th><th>Origen</th></tr></thead><tbody>${PREM.lista.map((f) => `<tr><td>${esc(f.email)}</td><td>${f.hasta < hoy ? '<span style="color:var(--rose)">Venció</span> ' : ""}${esc(f.hasta)}</td><td>${esc(f.origen || "")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Aún no hay familias Premium.</p>`}</section>
    <section class="card"><h2>Códigos</h2>${PREM.codigos.length ? `<div class="tbl"><table><thead><tr><th>Código</th><th class="num">Días</th><th>Nota</th><th>Estado</th></tr></thead><tbody>${PREM.codigos.map((c) => `<tr><td><b>${esc(c.codigo)}</b></td><td class="num">${c.dias}</td><td>${esc(c.nota || "")}</td><td>${c.usado_por ? "✅ Usado " + esc(String(c.usado_en || "").slice(0, 10)) : "⏳ Sin usar"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Aún no has creado códigos.</p>`}</section>`;
  }

  function vPermisos() {
    const central = D.docs.filter((d) => d.comunidad_id === CENTRAL && CENTRAL_COLS.some(([k]) => k === d.col));
    const porPlan = (id) => central.filter((d) => (d.data.plan || "gratis") === id).length;
    const coms = congregaciones().filter((c) => !ui.buscar || [c.nombre, c.ciudad, c.region].join(" ").toLowerCase().includes(ui.buscar.toLowerCase()));
    return `<div class="head"><div><p class="eyebrow">Súper administrador</p><h1>Permisos</h1></div><input class="search" id="buscar" type="search" placeholder="Buscar congregación" value="${esc(ui.buscar)}" aria-label="Buscar congregación"></div>
    <p class="muted">Cada congregación tiene un permiso. Con él ve abierto todo el material de la biblioteca central de ese nivel o menor; lo demás le aparece con candado. Las excepciones puntuales se hacen dentro de cada congregación. Si pones una fecha en "Vence", al pasar esa fecha la congregación vuelve a Inicial sola, y su administrador ve un aviso desde 14 días antes.</p>
    <section class="card"><h2>Niveles de permiso</h2><div class="tbl"><table><thead><tr><th>Nivel</th><th>Nombre</th><th>Descripción</th><th class="num">Material de este nivel</th><th class="num">Congregaciones</th></tr></thead><tbody>
      ${D.planes.map((p) => `<tr><td><span class="pill acc">${p.orden + 1}</span></td><td><input class="inp" data-plann="${esc(p.id)}" data-k="nombre" value="${esc(p.nombre)}" maxlength="30" aria-label="Nombre del permiso" style="width:130px"></td>
        <td><input class="inp" data-plann="${esc(p.id)}" data-k="descripcion" value="${esc(p.descripcion || "")}" maxlength="120" aria-label="Descripción" style="width:100%;min-width:220px"></td>
        <td class="num">${porPlan(p.id)}</td><td class="num">${congregaciones().filter((c) => (c.plan_id || "gratis") === p.id).length}</td></tr>`).join("")}</tbody></table></div>
      <p class="muted small">Los cambios de nombre y descripción se guardan al salir de la casilla.</p></section>
    ${vSolicitudes()}
    <section class="card"><h2>Permiso de cada congregación (${coms.length})</h2>
      ${coms.length ? `<div class="tbl"><table><thead><tr><th>Congregación</th><th>Ubicación</th><th>Permiso</th><th>Vence</th><th class="num">Material liberado</th><th class="num">Excepciones</th><th></th></tr></thead><tbody>
      ${coms.map((c) => { const lib = central.filter((d) => liberado(c, d)).length; const ex = D.excepciones.filter((e) => e.comunidad_id === c.id).length;
        return `<tr><td><b>${esc(c.nombre)}</b><div class="muted small">${miembrosDe(c.id).length} miembros</div></td><td class="small">${esc([c.ciudad, c.region].filter(Boolean).join(", ") || "–")}</td>
        <td>${planSelect(`data-plancom="${esc(c.id)}" aria-label="Permiso de ${esc(c.nombre)}"`, c.plan_id)}</td>
        <td><input class="inp" type="date" data-vence="${esc(c.id)}" value="${esc(c.plan_hasta || "")}" aria-label="Vencimiento del permiso de ${esc(c.nombre)}">${vencido(c) ? ' <span class="pill bad">Vencido</span>' : (c.plan_hasta && c.plan_hasta <= new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) ? ' <span class="pill warn">Por vencer</span>' : "")}</td>
        <td class="num">${lib} / ${central.length}</td><td class="num">${ex || "–"}</td>
        <td><button class="btn line sm" data-act="verCom" data-id="${esc(c.id)}">Excepciones ›</button></td></tr>`; }).join("")}</tbody></table></div>` : `<p class="empty">No hay congregaciones.</p>`}</section>`;
  }

  /* ---------- clases modelo ---------- */
  const srcDe = (x) => !x ? "" : (/^img\//.test(x) ? "/" + x : blobUrl(x));
  const CAMPOS_M = [["numero", "Número de la clase", "number"], ["titulo", "Título", "text"], ["subtitulo", "Frase o subtítulo", "text"], ["parabola", "Referencia del museo (opcional)", "text"], ["cita", "Pasaje bíblico", "text"],
    ["objetivo", "Objetivo de la clase (solo lo ve el equipo)", "area"], ["resumen", "Texto para niños y familias (lo ven todos)", "area"], ["versiculo", "Versículo para memorizar", "area"], ["versiculoCita", "Cita del versículo", "text"],
    ["guia", "Guía para el maestro (solo la ve el equipo; opcional si subes la guía en PDF)", "area"], ["preguntasRepaso", "Preguntas de repaso para el cierre de la clase (una pregunta por línea; solo las ve el equipo)", "area"], ["tarea", "Tarea para la casa (la ven todos)", "area"], ["consideraciones", "Qué traer / consideraciones (lo ven todos)", "area"]];
  function vMaestras(seg) {
    const ms = docsDe(CENTRAL, "maestras").sort((a, b) => (a.data.numero || 0) - (b.data.numero || 0));
    const head = `<div class="head"><div><p class="eyebrow">Para todas las congregaciones</p><h1>Biblioteca central</h1></div></div>
    <div class="row between"><div class="seg" role="group" aria-label="Tipo de material">${seg.map(([k, n]) => `<button aria-pressed="${ui.bib === k}" data-bib="${k}">${n}</button>`).join("")}</div>
    <button class="btn sm" data-act="nuevaMaestra">+ Nueva clase</button></div>
    <p class="muted">Clases listas para usar: texto para las familias, guía para el maestro, portada y archivos en orden. Cada congregación la programa en su app (Clases → Biblioteca de clases) con la fecha de su propia clase.</p>`;
    const d = ui.maestra && ms.find((x) => x.id === ui.maestra);
    if (d) return head + editorMaestra(d);
    return head + (ms.length ? `<div class="tbl"><table><thead><tr><th></th><th class="num">N°</th><th>Clase</th><th>Plan</th><th class="num">Archivos</th><th class="num">Congregaciones</th><th></th></tr></thead><tbody>
      ${ms.map((m) => { const usos = new Set(D.docs.filter((x) => x.col === "clases" && x.data.base === m.id).map((x) => x.comunidad_id)).size;
        return `<tr><td>${m.data.portadaMini || m.data.portada ? `<img class="thumb" src="${esc(srcDe(m.data.portadaMini || m.data.portada))}" alt="">` : ""}</td><td class="num"><b>${esc(m.data.numero ?? "")}</b></td>
        <td><b>${esc(m.data.titulo || "")}</b><div class="small muted">${esc(m.data.cita || "")}${m.data.subtitulo ? " · " + esc(m.data.subtitulo) : ""}</div></td>
        <td>${planSelect(`data-mplan="${esc(m.id)}" aria-label="Plan"`, m.data.plan)}</td><td class="num">${(m.data.archivos || []).length}</td><td class="num">${usos}</td>
        <td><button class="btn line sm" data-act="editMaestra" data-id="${esc(m.id)}">Editar</button></td></tr>`; }).join("")}</tbody></table></div>` : `<p class="empty">Aún no hay clases modelo.</p>`);
  }
  function editorMaestra(d) {
    const x = d.data; const as = x.archivos || []; const pg = ui.subida;
    return `<section class="card mae"><div class="row between"><button class="btn ghost sm" data-act="cerrarMaestra">‹ Todas las clases</button><button class="btn danger sm" data-act="borrarMaestra" data-id="${esc(d.id)}">Eliminar clase</button></div>
      <div class="mae-grid"><div class="mae-portada">${x.portada ? `<img src="${esc(srcDe(x.portada))}" alt="Portada">` : `<div class="empty">Sin portada</div>`}
        <label class="btn line sm" for="mPortada">Cambiar portada (imagen)</label><input type="file" id="mPortada" accept="image/*" hidden></div>
      <form class="form" id="fMaestra">${CAMPOS_M.map(([k, l, t]) => `<div class="field" ${t === "area" ? 'style="grid-column:1/-1"' : ""}><label for="m_${k}">${l}</label>${t === "area" ? `<textarea class="inp" id="m_${k}" rows="${k === "guia" ? 12 : 4}">${esc(x[k] || "")}</textarea>` : `<input class="inp" id="m_${k}" type="${t}" value="${esc(x[k] ?? "")}">`}</div>`).join("")}
        <div class="field" style="grid-column:1/-1"><button class="btn" type="submit">Guardar textos</button></div></form></div></section>
    <section class="card"><h2>Archivos de la clase (en orden)</h2><p class="muted small">Se muestran numerados en este orden (usa ↑ ↓). Marca quién puede verlos: <b>Niños y familias</b> los ven y descargan todos; los que marques <b>solo para Maestros</b> no se copian a las familias, solo los ve el equipo de cada congregación.</p>
      <div class="drop" id="dropM"><b>Arrastra aquí los archivos</b><span class="muted small">PDF, Word, PowerPoint, Excel, imágenes, audio o video de hasta ${MAXMB} MB</span>
        <label class="btn" for="mFiles" style="align-self:center">📎 Elegir archivos para subir</label><input type="file" id="mFiles" multiple accept="${ACEPTA}" hidden></div>
      ${pg ? `<p class="small"><b>${pg.hecho < pg.total ? `Subiendo ${pg.hecho} de ${pg.total}…` : `Listo: ${pg.total - pg.errores.length} subidos`}</b> ${pg.errores.map(esc).join(" · ")}</p>` : ""}
      ${as.length ? `<div class="tbl"><table><tbody>${as.map((a, i) => `<tr><td class="num"><b>${i + 1}</b></td>
        <td><input class="inp" data-anombre="${i}" value="${esc(a.nombre || "")}" aria-label="Nombre del archivo" style="width:100%;min-width:180px"><div class="small muted"><a href="${esc(blobUrl(a.asset))}" target="_blank" rel="noopener">${esc(a.archivo || "")}</a></div></td>
        <td class="ticks"><label><input type="checkbox" data-aver="${i}" data-k="ninos" ${verNinos(a) ? "checked" : ""}> 👧 Niños y familias</label><label><input type="checkbox" data-aver="${i}" data-k="maestros" ${verMaestros(a) ? "checked" : ""}> 🧑‍🏫 Maestros</label></td>
        <td class="row"><button class="btn ghost sm" data-amov="${i}" data-d="-1" ${i ? "" : "disabled"} aria-label="Subir">↑</button><button class="btn ghost sm" data-amov="${i}" data-d="1" ${i < as.length - 1 ? "" : "disabled"} aria-label="Bajar">↓</button><button class="btn danger sm" data-aborrar="${i}">Quitar</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">Esta clase aún no tiene archivos.</p>`}</section>`;
  }
  /* ---------- personajes bíblicos y museo de parábolas ---------- */
  const SALAS_M = [["parabolas", "Parábolas"], ["milagros", "Milagros"], ["tribus", "Las 12 tribus"], ["lugares", "Lugares"], ["animales", "Animales"]];
  const ICONOS_MUSEO = [["semilla", "Semilla"], ["oveja", "Oveja"], ["moneda", "Moneda"], ["corazon", "Corazón"], ["camino", "Camino"], ["casa", "Casa"], ["arbol", "Árbol"], ["perla", "Perla"], ["lampara", "Lámpara"], ["talentos", "Talentos"]];
  const FICHA = {
    biblicos: { uno: "personaje", nuevo: "+ Nuevo personaje", vacio: "Aún no hay personajes bíblicos en la biblioteca central.", nombre: (x) => x.nombre || "(sin nombre)", sub: (x) => x.titulo || "",
      ayuda: "Los personajes aparecen en Biblia → Museo Bíblico → Personajes («Fichas con versículos») de todas las congregaciones. Los versículos marcan al personaje cuando los niños leen esos pasajes.",
      campos: [["nombre", "Nombre", "text", "David"], ["titulo", "Cómo lo conocemos", "text", "El pastor que llegó a ser rey"], ["orden", "Orden", "number", ""],
        ["descripcion", "Su historia para niños", "area", "Quién era, qué hizo y qué nos enseña."], ["citasTxt", "Versículos donde aparece (uno por línea)", "area", "1 Samuel 16:13\n1 Samuel 17:45-47\nSalmos 23"]] },
    parabolas: { uno: "cuadro", nuevo: "+ Nueva obra", vacio: "Aún no hay obras del Museo Bíblico en la biblioteca central. Mientras no haya, cada congregación ve las obras de base de cada sala.", nombre: (x) => x.titulo || "(sin título)", sub: (x) => x.cita || "",
      ayuda: "Las obras aparecen en Biblia → Museo Bíblico de todas las congregaciones, en la sala que elijas (Parábolas, Milagros, Las 12 tribus, Lugares o Animales). En Parábolas, una obra con el mismo título que una de base la reemplaza; en las otras salas, al subir obras propias se reemplazan las de base.",
      campos: [["titulo", "Título", "text", "La oveja perdida"], ["sala", "Sala del museo", "sala", ""], ["emoji", "Emoji (si no hay imagen)", "text", "🐟"], ["cita", "Pasaje", "text", "Lucas 15:3-7"], ["orden", "Orden en el museo", "number", ""], ["icono", "Dibujo (si no hay imagen)", "icono", ""],
        ["resumen", "La historia", "area", ""], ["ensenanza", "¿Qué nos enseña?", "area", ""], ["pregunta", "Pregunta para conversar en familia", "area", ""]] }
  };
  function vFichas(seg) {
    const col = ui.bib, F = FICHA[col];
    const items = docsDe(CENTRAL, col).sort((a, b) => (Number(a.data.orden) || 0) - (Number(b.data.orden) || 0) || F.nombre(a.data).localeCompare(F.nombre(b.data), "es"));
    const head = `<div class="head"><div><p class="eyebrow">Para todas las congregaciones</p><h1>Biblioteca central</h1></div></div>
    <div class="row between"><div class="seg" role="group" aria-label="Tipo de material">${seg.map(([k, n]) => `<button aria-pressed="${ui.bib === k}" data-bib="${k}">${n}</button>`).join("")}</div>
    <button class="btn sm" data-act="nuevaFicha">${F.nuevo}</button></div><p class="muted">${F.ayuda} Con la columna "Plan" decides qué permiso lo libera.</p>`;
    const d = ui.ficha && items.find((x) => x.id === ui.ficha);
    if (d) return head + editorFicha(col, d);
    return head + (items.length ? `<div class="tbl"><table><thead><tr><th class="num">Orden</th><th></th><th>${col === "biblicos" ? "Personaje" : "Cuadro"}</th><th>Plan</th><th class="num">${col === "biblicos" ? "Versículos" : ""}</th><th></th></tr></thead><tbody>
      ${items.map((m) => `<tr><td class="num">${esc(m.data.orden ?? "")}</td>
        <td>${col === "biblicos" ? ((m.data.fotos || [])[0] ? `<img class="thumb" src="${esc(blobUrl(m.data.fotos[0]))}" alt="" loading="lazy">` : '<span class="thumb vacio">👤</span>') : (m.data.img ? `<img class="thumb" src="${esc(blobUrl(m.data.img))}" alt="" loading="lazy">` : `<span class="thumb vacio">${esc((ICONOS_MUSEO.find(([k]) => k === m.data.icono) || ["", "🖼"])[1])}</span>`)}</td>
        <td><b>${esc(F.nombre(m.data))}</b><div class="small muted">${esc(F.sub(m.data))}</div></td>
        <td>${planSelect(`data-fplan="${esc(m.id)}" aria-label="Plan"`, m.data.plan)}</td>
        <td class="num">${col === "biblicos" ? (m.data.citas || []).length : ""}</td>
        <td><button class="btn line sm" data-act="editFicha" data-id="${esc(m.id)}">Editar</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">${F.vacio}</p>`);
  }
  function editorFicha(col, d) {
    const F = FICHA[col], x = { ...d.data, citasTxt: (d.data.citas || []).map((c) => c.ref).join("\n") };
    const campo = ([k, l, t, ph]) => `<div class="field" ${t === "area" ? 'style="grid-column:1/-1"' : ""}><label for="f_${k}">${l}</label>${
      t === "area" ? `<textarea class="inp" id="f_${k}" rows="${k === "descripcion" || k === "resumen" ? 6 : 4}" placeholder="${esc(ph)}">${esc(x[k] || "")}</textarea>`
      : t === "sala" ? `<select class="inp" id="f_${k}">${SALAS_M.map(([v, n]) => `<option value="${v}" ${v === (x.sala || "parabolas") ? "selected" : ""}>${n}</option>`).join("")}</select>`
      : t === "icono" ? `<select class="inp" id="f_${k}">${ICONOS_MUSEO.map(([v, n]) => `<option value="${v}" ${v === (x.icono || "semilla") ? "selected" : ""}>${n}</option>`).join("")}</select>`
      : `<input class="inp" id="f_${k}" type="${t}" value="${esc(x[k] ?? "")}" placeholder="${esc(ph)}">`}</div>`;
    const fotos = col === "biblicos" ? `<div class="mae-portada">${[0, 1].map((i) => (x.fotos || [])[i] ? `<img src="${esc(blobUrl(x.fotos[i]))}" alt="Foto ${i + 1}"><button class="btn ghost sm" type="button" data-act="quitarFotoFicha" data-i="${i}">Quitar foto ${i + 1}</button>` : "").join("")}
        ${(x.fotos || []).length ? "" : `<div class="empty">Sin foto</div>`}
        ${(x.fotos || []).length < 2 ? `<label class="btn line sm" for="fFoto">Agregar foto (PNG con fondo transparente)</label><input type="file" id="fFoto" accept="image/png,image/jpeg,image/webp" hidden>` : ""}</div>` : `<div class="mae-portada">${x.img ? `<img src="${esc(blobUrl(x.img))}" alt="Imagen del cuadro"><button class="btn ghost sm" type="button" data-act="quitarImgCuadro">Quitar imagen</button>` : `<div class="empty">Sin imagen: se muestra el dibujo elegido en "Dibujo".</div>`}
        <label class="btn line sm" for="fCuadro">${x.img ? "Cambiar imagen" : "Subir imagen del cuadro"}</label><input type="file" id="fCuadro" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
        <p class="small muted">Se ve enmarcada en el museo. Mejor horizontal (4:3).</p></div>`;
    return `<section class="card mae"><div class="row between"><button class="btn ghost sm" data-act="cerrarFicha">‹ Volver a la lista</button><button class="btn danger sm" data-act="borrarFicha" data-id="${esc(d.id)}">Eliminar ${F.uno}</button></div>
      <div class="mae-grid">${fotos}<form class="form" id="fFicha">${F.campos.map(campo).join("")}
        <div class="field" style="grid-column:1/-1"><button class="btn" type="submit">Guardar ${F.uno}</button></div></form></div></section>`;
  }
  const fichaActual = () => D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === ui.bib && x.id === ui.ficha);
  async function guardarFicha(d, data) {
    const ahora = new Date().toISOString();
    const { error } = await sb.from("docs").upsert({ comunidad_id: CENTRAL, col: d.col, id: d.id, data, actualizado: ahora });
    if (error) throw error; d.data = data; d.actualizado = ahora;
  }
  const citasDe = (txt) => String(txt || "").split(/[;\n]+/).map((r) => r.trim()).filter(Boolean).map((ref) => ({ ref }));

  /* ---------- álbum bíblico: 100 láminas ---------- */
  const LAM_TOTAL = 100;
  const LAM_SECC = [[1, 7, "Los comienzos"], [8, 22, "Los patriarcas"], [23, 27, "Éxodo y conquista"], [28, 38, "Jueces y transición al reino"], [39, 47, "Reyes de Israel"], [48, 63, "Reyes y profetas"], [64, 73, "Exilio y regreso"], [74, 79, "La llegada de Jesús"], [80, 96, "Jesús y sus discípulos"], [97, 100, "La Iglesia comienza"]];
  const lamBase = (n) => "img/album/" + String(n).padStart(3, "0") + ".webp";
  const lamId = (n) => "lamina-" + String(n).padStart(3, "0");
  const lamDoc = (n) => D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "laminas" && Number(x.data.numero) === Number(n));
  const esVideo = (p) => /\.(mp4|webm)$/i.test(p || "");
  const lamMedia = (d, cls, n) => d && d.data.img ? (esVideo(d.data.img) ? `<video class="${cls}" src="${esc(blobUrl(d.data.img))}" autoplay muted loop playsinline></video>` : `<img class="${cls}" src="${esc(blobUrl(d.data.img))}" alt="" loading="lazy">`) : (n ? `<img class="${cls}" src="${lamBase(n)}" alt="" loading="lazy">` : "");
  function vLaminas(seg) {
    const hechas = Array.from({ length: LAM_TOTAL }, (_, i) => lamDoc(i + 1)).filter((d) => d && d.data.img).length; // reemplazadas desde el panel
    const pg = ui.subida;
    let out = `<div class="head"><div><p class="eyebrow">Para todas las congregaciones</p><h1>Biblioteca central</h1></div></div>
    <div class="row between"><div class="seg" role="group" aria-label="Tipo de material">${seg.map(([k, n]) => `<button aria-pressed="${ui.bib === k}" data-bib="${k}">${n}</button>`).join("")}</div><span class="pill">${hechas} de ${LAM_TOTAL} reemplazadas</span></div>
    <p class="muted">Las 100 láminas del Álbum bíblico, ya con nombre, cita y frase (si aún no aparecen, ejecuta <b>supabase/album_laminas.sql</b>). Las 100 ya tienen su imagen base; si subes otra (o una animación) para una lámina, la reemplaza en todos los álbumes.</p>`;
    const d = ui.ficha && lamDoc(ui.ficha);
    if (ui.ficha) return out + editorLamina(Number(ui.ficha), d);
    out += `<label class="drop" id="dropL" for="lFiles"><b>Arrastra aquí varias láminas a la vez</b><span class="muted small">Nombra cada archivo con su número y el personaje, por ejemplo <b>009-Moisés.webp</b> o <b>14 Débora.png</b>: se ubica sola en su casilla. Sirven PNG, JPG, WEBP, GIF animado, MP4 o WEBM de hasta ${MAXMB} MB.</span>
      <input type="file" id="lFiles" multiple accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" hidden><span class="btn" style="align-self:center;margin-top:6px">📎 Elegir láminas para subir</span></label>
    ${pg ? `<section class="card"><b>${pg.hecho < pg.total ? `Subiendo ${pg.hecho} de ${pg.total}…` : `Listo: ${pg.total - pg.errores.length} de ${pg.total} láminas subidas`}</b><div class="prog"><i style="width:${(pg.hecho / pg.total) * 100}%"></i></div>${pg.errores.length ? `<p class="small" style="color:var(--rose)">${pg.errores.map(esc).join("<br>")}</p>` : ""}</section>` : ""}
    ${LAM_SECC.map(([a, z, t]) => `<h3 class="lam-sec">${esc(t)} <span class="muted small">(${a}–${z})</span></h3><div class="lam-grid">${Array.from({ length: z - a + 1 }, (_, i) => { const n = a + i, x = lamDoc(n);
      return `<button class="lam-cel${x && x.data.img ? " ok" : ""}" data-act="editLamina" data-n="${n}" aria-label="Lámina ${n}${x && x.data.nombre ? ": " + esc(x.data.nombre) : ""}"><span class="lam-n">${n}</span>${lamMedia(x, "lam-m", n)}<span class="lam-t">${esc((x && x.data.nombre) || "Sin nombre")}</span></button>`; }).join("")}</div>`).join("")}`;
    return out;
  }
  function editorLamina(n, d) {
    const x = (d && d.data) || {};
    const bib = docsDe(CENTRAL, "biblicos").sort((a, b) => String(a.data.nombre || "").localeCompare(String(b.data.nombre || ""), "es"));
    return `<section class="card mae"><div class="row between"><button class="btn ghost sm" data-act="cerrarFicha">‹ Todas las láminas</button><span class="row"><button class="btn ghost sm" data-act="editLamina" data-n="${n - 1}" ${n > 1 ? "" : "disabled"}>‹ N° ${n - 1}</button><button class="btn ghost sm" data-act="editLamina" data-n="${n + 1}" ${n < LAM_TOTAL ? "" : "disabled"}>N° ${n + 1} ›</button></span></div>
      <div class="mae-grid"><div class="mae-portada">${lamMedia(d, "", n)}${x.img ? "" : `<p class="small muted">Imagen base del álbum. Puedes reemplazarla por otra o por una animación.</p>`}
        <label class="btn line sm" for="lFoto">${x.img ? "Cambiar imagen o animación" : "Subir imagen o animación"}</label><input type="file" id="lFoto" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" hidden>
        ${x.img ? `<button class="btn ghost sm" type="button" data-act="quitarImgLamina">Quitar imagen</button>` : ""}</div>
      <form class="form" id="fLamina"><div class="field"><label>Número</label><input class="inp" value="${n}" disabled></div>
        <div class="field"><label for="l_nombre">Personaje</label><input class="inp" id="l_nombre" value="${esc(x.nombre || "")}" placeholder="Moisés"></div>
        <div class="field"><label for="l_cita">Dónde aparece</label><input class="inp" id="l_cita" value="${esc(x.cita || "")}" placeholder="Éxodo 3"></div>
        <div class="field"><label for="l_biblico">Su ficha en Personajes bíblicos (opcional)</label><select class="inp" id="l_biblico"><option value="">— Ninguna —</option>${bib.map((b) => `<option value="c_${esc(b.id)}" ${x.biblico === "c_" + b.id ? "selected" : ""}>${esc(b.data.nombre || b.id)}</option>`).join("")}</select></div>
        <div class="field" style="grid-column:1/-1"><label for="l_quien">¿Quién fue?</label><textarea class="inp" id="l_quien" rows="3">${esc(x.quien || "")}</textarea></div>
        <div class="field" style="grid-column:1/-1"><label for="l_leer">📖 Para leer</label><textarea class="inp" id="l_leer" rows="1">${esc(x.leer || "")}</textarea></div>
        <div class="field" style="grid-column:1/-1"><label for="l_recordamos">⭐ Lo recordamos por</label><textarea class="inp" id="l_recordamos" rows="1">${esc(x.recordamos || "")}</textarea></div>
        <div class="field" style="grid-column:1/-1"><label for="l_valor">❤️ Valor</label><textarea class="inp" id="l_valor" rows="1">${esc(x.valor || "")}</textarea></div>
        <div class="field" style="grid-column:1/-1"><label for="l_sabias">💡 ¿Sabías que...?</label><textarea class="inp" id="l_sabias" rows="2">${esc(x.sabias || "")}</textarea></div>
        <div class="field" style="grid-column:1/-1"><label for="l_aprendo">✨ Lo que aprendo</label><textarea class="inp" id="l_aprendo" rows="2">${esc(x.aprendo || "")}</textarea></div>
        <div class="field" style="grid-column:1/-1"><label for="l_frase">Frase de la lámina (se lee al tocarla)</label><textarea class="inp" id="l_frase" rows="3" maxlength="220" placeholder="Guió al pueblo de Dios fuera de Egipto.">${esc(x.frase || "")}</textarea></div>
        <div class="field" style="grid-column:1/-1"><button class="btn" type="submit">Guardar lámina</button></div></form></div></section>`;
  }
  async function guardarLamina(n, cambios) {
    const d = lamDoc(n); const ahora = new Date().toISOString();
    const data = { ...(d ? d.data : { numero: n, plan: "gratis" }), ...cambios, numero: n };
    const id = d ? d.id : lamId(n);
    const { error } = await sb.from("docs").upsert({ comunidad_id: CENTRAL, col: "laminas", id, data, actualizado: ahora }); if (error) throw error;
    if (d) { d.data = data; d.actualizado = ahora; } else D.docs.push({ comunidad_id: CENTRAL, col: "laminas", id, data, actualizado: ahora });
  }
  async function subirLaminas(files) {
    files = [...files]; if (!files.length) return;
    ui.subida = { hecho: 0, total: files.length, errores: [] }; render();
    for (const f of files) {
      try {
        const m = f.name.match(/^\D*?(\d{1,3})[\s._-]*(.*?)\.[a-z0-9]+$/i); const n = m ? Number(m[1]) : 0;
        if (!n || n > LAM_TOTAL) throw new Error("el nombre debe empezar con el número de la lámina (1 a " + LAM_TOTAL + ")");
        const viejo = lamDoc(n) && lamDoc(n).data.img; const { path } = await subirArchivoCentral(f);
        const nombre = (m[2] || "").replace(/[_-]+/g, " ").trim(); const prev = lamDoc(n);
        await guardarLamina(n, { img: path, ...(nombre && !(prev && prev.data.nombre) ? { nombre } : {}) });
        if (viejo) await sb.storage.from(BUCKET).remove([viejo]);
      } catch (e) { ui.subida.errores.push(f.name + ": " + (e.message || e)); }
      ui.subida.hecho++; render();
    }
    toast(ui.subida.errores.length ? "Algunas láminas no se subieron: revisa el detalle" : "¡Láminas subidas!");
  }

  const verNinos = (a) => a.ninos !== undefined ? !!a.ninos : a.para !== "Maestro";
  const verMaestros = (a) => a.maestros !== undefined ? !!a.maestros : true;
  async function guardarMaestra(d, data) {
    const { error } = await sb.from("docs").upsert({ comunidad_id: CENTRAL, col: "maestras", id: d.id, data, actualizado: new Date().toISOString() });
    if (error) throw error; d.data = data;
  }
  async function subirArchivoCentral(f) {
    const ext = (f.name.split(".").pop() || "").toLowerCase(); if (!TIPOS[ext]) throw new Error("ese formato no se puede subir (usa PDF, Word, PowerPoint, Excel, imagen, audio o video)"); if (f.size > MAXMB * 1024 * 1024) throw new Error(`pesa más de ${MAXMB} MB`);
    const path = CENTRAL + "/" + crypto.randomUUID() + "." + ext;
    const { error } = await sb.storage.from(BUCKET).upload(path, f, { contentType: TIPOS[ext], cacheControl: "31536000" }); if (error) throw error;
    return { path, ext };
  }
  async function subirArchivosMaestra(files) {
    const d = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "maestras" && x.id === ui.maestra); if (!d) return;
    files = [...files]; if (!files.length) { toast("No llegó ningún archivo. Prueba con el botón \"Elegir archivos\"."); return; }
    ui.subida = { hecho: 0, total: files.length, errores: [] }; render();
    for (const f of files) {
      try { const { path } = await subirArchivoCentral(f); const archivos = (d.data.archivos || []).concat([{ nombre: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim(), archivo: f.name, asset: path, tamano: f.size, ninos: true, maestros: true }]);
        await guardarMaestra(d, { ...d.data, archivos }); }
      catch (e) { ui.subida.errores.push(f.name + ": " + (e.message || e)); }
      ui.subida.hecho++; render();
    }
    if (ui.subida.errores.length) toast("Algunos archivos no se subieron: revisa el detalle");
  }

  function vSolicitudes() {
    const pend = D.solicitudes.filter((x) => x.estado === "pendiente"); const otras = D.solicitudes.filter((x) => x.estado !== "pendiente").slice(0, 10);
    const fila = (x) => { const u = usuario(x.user_id) || {}; return `<tr><td><b>${esc(x.titulo || x.doc_id)}</b><div class="muted small">${esc(COLN[x.col] || x.col || "")}</div>${x.mensaje ? `<div class="small">"${esc(x.mensaje)}"</div>` : ""}</td>
      <td class="small">${esc(nombreCom(x.comunidad_id))}<br><span class="muted">${esc(u.nombre || u.email || "")}</span></td><td class="small">${fmtFechaHora(x.creado)}</td>
      <td>${x.estado === "pendiente" ? `<div class="row"><button class="btn sm" data-sol="${esc(x.id)}" data-v="aprobar">Liberar</button><button class="btn ghost sm" data-sol="${esc(x.id)}" data-v="rechazar">Rechazar</button></div>` : `<span class="pill ${x.estado === "aprobada" ? "ok" : ""}">${x.estado === "aprobada" ? "Liberado" : "Rechazada"}</span>`}</td></tr>`; };
    return `<section class="card"><h2>Solicitudes de acceso (${pend.length})</h2><p class="muted small">Los administradores de cada congregación pueden pedir material que les aparece con candado. "Liberar" lo abre solo para esa congregación.</p>
      ${pend.length + otras.length ? `<div class="tbl"><table><thead><tr><th>Material</th><th>Congregación</th><th>Fecha</th><th></th></tr></thead><tbody>${pend.concat(otras).map(fila).join("")}</tbody></table></div>` : `<p class="empty">No hay solicitudes.</p>`}</section>`;
  }

  function vForos() {
    const coms = congregaciones();
    const fs = D.foros.filter((f) => ui.foroCom === "" ? !f.comunidad_id : f.comunidad_id === ui.foroCom);
    const raiz = fs.filter((f) => !f.padre_id || !fs.some((x) => x.id === f.padre_id));
    const fila = (f, sub) => `<tr><td>${sub ? "↳ " : ""}<b>${esc(f.nombre)}</b>${f.descripcion ? `<div class="small muted">${esc(f.descripcion)}</div>` : ""}</td>
      <td><select class="inp" data-foro="${esc(f.id)}" data-k="lectura" aria-label="Quién lee">${Object.entries(NIVN).map(([k, n]) => `<option value="${k}" ${f.lectura === k ? "selected" : ""}>${n}</option>`).join("")}</select></td>
      <td><select class="inp" data-foro="${esc(f.id)}" data-k="escritura" aria-label="Quién escribe">${Object.entries(NIVN).map(([k, n]) => `<option value="${k}" ${f.escritura === k ? "selected" : ""}>${n}</option>`).join("")}</select></td>
      <td>${f.comunidad_id ? `<select class="inp" data-foro="${esc(f.id)}" data-k="ninos" aria-label="Niños"><option value="false">No</option><option value="true" ${f.ninos ? "selected" : ""}>Sí, con aprobación</option></select>` : '<span class="muted small">Solo adultos</span>'}</td>
      <td><button class="btn danger sm" data-borrarforo="${esc(f.id)}">Eliminar</button></td></tr>`;
    const pend = D.mensajes;
    return `<div class="head"><div><p class="eyebrow">Súper administrador</p><h1>Foros</h1></div>
      <select class="inp" id="foroCom" aria-label="Foros de"><option value="">Foros generales (todas las congregaciones)</option>${coms.map((c) => `<option value="${esc(c.id)}" ${ui.foroCom === c.id ? "selected" : ""}>${esc(c.nombre)}</option>`).join("")}</select></div>
    <p class="muted small">Tú decides quién puede leer y escribir en cada foro. "Miembros" en un foro general significa cualquier persona inscrita en alguna congregación; en un foro de congregación, solo sus miembros. Los niños escriben solo en foros de su congregación marcados para niños, y sus mensajes esperan la aprobación de un maestro.</p>
    <section class="card">${fs.length ? `<div class="tbl"><table><thead><tr><th>Foro</th><th>Quién lee</th><th>Quién escribe</th><th>Niños</th><th></th></tr></thead><tbody>
      ${raiz.map((f) => fila(f, false) + fs.filter((x) => x.padre_id === f.id).map((x) => fila(x, true)).join("")).join("")}</tbody></table></div>` : `<p class="empty">No hay foros aquí todavía.</p>`}
      <form class="row" id="fForo"><input class="inp" id="foroNom" placeholder="Nombre del nuevo foro" maxlength="80" aria-label="Nombre del nuevo foro" style="min-width:220px">
      <select class="inp" id="foroPadre" aria-label="Dentro de"><option value="">Foro principal</option>${raiz.map((f) => `<option value="${esc(f.id)}">Subforo de ${esc(f.nombre)}</option>`).join("")}</select>
      <button class="btn sm" type="submit">Crear foro</button></form></section>
    <section class="card"><h2>Mensajes por revisar (${pend.length})</h2><p class="muted small">Mensajes de niños esperando aprobación y mensajes reportados, de todas las congregaciones.</p>
      ${pend.length ? `<div class="tbl"><table><thead><tr><th>Mensaje</th><th>Foro / tema</th><th>Estado</th><th></th></tr></thead><tbody>${pend.map((m) => { const fo = D.foros.find((f) => m.temas && f.id === m.temas.foro_id) || {}; return `<tr><td>${esc(String(m.texto).slice(0, 220))}<div class="small muted">${esc(m.como ? m.como + " (con " + m.autor + ")" : m.autor)} · ${fmtFechaHora(m.creado)}</div></td>
        <td class="small">${esc(fo.nombre || "")}${fo.comunidad_id ? " · " + esc(nombreCom(fo.comunidad_id)) : ""}<br><span class="muted">${esc((m.temas && m.temas.titulo) || "")}</span></td>
        <td>${m.estado === "pendiente" ? '<span class="pill warn">Pendiente</span>' : m.estado === "oculto" ? '<span class="pill">Oculto</span>' : ""}${m.reportes ? ` <span class="pill bad">${m.reportes} reporte${m.reportes > 1 ? "s" : ""}</span>` : ""}</td>
        <td class="row"><button class="btn sm" data-msg="${esc(m.id)}" data-v="publicado">Aprobar</button><button class="btn ghost sm" data-msg="${esc(m.id)}" data-v="oculto">Ocultar</button><button class="btn danger sm" data-msg="${esc(m.id)}" data-v="borrar">Eliminar</button></td></tr>`; }).join("")}</tbody></table></div>` : `<p class="empty">No hay mensajes por revisar.</p>`}</section>`;
  }

  function vUsuarios() {
    const q = ui.buscar.toLowerCase();
    const us = D.usuarios.filter((u) => !q || [u.nombre, u.email, ...(u.comunidades || []).map((c) => c.nombre)].join(" ").toLowerCase().includes(q));
    return `<div class="head"><div><p class="eyebrow">Súper administrador</p><h1>Usuarios</h1></div><div class="row"><input class="search" id="buscar" type="search" placeholder="Buscar por nombre, correo o congregación" value="${esc(ui.buscar)}" aria-label="Buscar usuario"><button class="btn ghost" data-act="csv">Descargar CSV</button></div></div>
    <div class="tbl"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Congregaciones</th><th>Registro</th><th>Último ingreso</th><th>Estado</th><th></th></tr></thead><tbody>
    ${us.map((u) => `<tr><td><b>${esc(u.nombre || "Sin nombre")}</b>${u.es_super ? ' <span class="pill acc">Súper admin</span>' : ""}</td><td>${esc(u.email)}</td>
      <td class="small">${(u.comunidades || []).map((c) => `${esc(c.nombre)} <span class="muted">(${ROLN[c.rol] || c.rol})</span>`).join("<br>") || '<span class="muted">Sin congregación</span>'}</td>
      <td class="small">${fmtFecha(u.creado)}</td><td class="small">${fmtFechaHora(u.ultimo_ingreso)}</td>
      <td>${u.suspendido ? '<span class="pill bad">Suspendido</span>' : '<span class="pill ok">Activo</span>'}</td>
      <td>${u.user_id === yo.id ? "" : `<button class="btn ${u.suspendido ? "ghost" : "danger"} sm" data-susp="${esc(u.user_id)}" data-v="${u.suspendido ? "0" : "1"}">${u.suspendido ? "Reactivar" : "Suspender"}</button>`}</td></tr>`).join("") || `<tr><td colspan="7" class="muted">Ningún usuario coincide.</td></tr>`}
    </tbody></table></div><p class="muted small">Suspender quita todo el acceso de esa cuenta a la app y sus datos, sin borrarla. Puedes reactivarla cuando quieras.</p>`;
  }

  /* nombre de la clase (parábola) que corresponde a un cuento, según las Clases programadas */
  function claseDeCuentoP(d) { const n = d.data.clase != null ? Number(d.data.clase) : Number(d.data.numero) > 0 ? Math.floor((Number(d.data.numero) - 1) / 2) + 1 : null; if (!n) return "";
    const m = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "maestras" && Number(x.data.numero) === n); return m ? String(m.data.titulo || m.data.nombre || "").trim() : ""; }
  function vBiblioteca() {
    const seg = [["maestras", "Clases"], ["cuentos", "Cuentos"], ["recursos", "Recursos"], ["biblicos", "Personajes bíblicos"], ["parabolas", "Museo Bíblico"], ["laminas", "Álbum (láminas)"]];
    if (ui.bib === "maestras") return vMaestras(seg);
    if (ui.bib === "laminas") return vLaminas(seg);
    if (ui.bib === "biblicos" || ui.bib === "parabolas") return vFichas(seg);
    if (ui.bib === "materiales" || ui.bib === "matprofes") ui.bib = "recursos";
    const rec = ui.bib === "recursos";
    const items = D.docs.filter((x) => x.comunidad_id === CENTRAL && enBib(x)).sort((a, b) => ui.bib === "cuentos" ? (a.data.numero || 0) - (b.data.numero || 0) : (a.actualizado < b.actualizado ? 1 : -1));
    const pg = ui.subida;
    return `<div class="head"><div><p class="eyebrow">Para todas las congregaciones</p><h1>Biblioteca central</h1></div></div>
    <p class="muted">Lo que subas aquí aparece en la app de <b>todas</b> las congregaciones, marcado como "Biblioteca central". Los recursos marcados "Solo maestros" los ven solo maestros y administradores. Cada recurso puede tener varios archivos bajo un mismo título. Con "Libera desde" puedes dejar programado que un material se abra solo en una fecha. Con la columna "Plan" decides qué permiso lo libera: lo <b>Inicial</b> lo ven todas; lo <b>Avanzado</b> o <b>Completo</b> aparece con candado en las congregaciones con un permiso menor. En cada congregación puedes hacer excepciones.</p>
    <div class="row between"><div class="seg" role="group" aria-label="Tipo de material">${seg.map(([k, n]) => `<button aria-pressed="${ui.bib === k}" data-bib="${k}">${n}</button>`).join("")}</div>
    ${ui.bib === "cuentos" ? (() => { const n = docsDe(CENTRAL, "cuentos").filter((d) => !d.data.claseNombre && claseDeCuentoP(d)).length; return n ? `<button class="btn sm" data-act="nombresParabola">📚 Poner el nombre de la parábola desde Clases (${n})</button>` : ""; })() : ""}<button class="btn ghost sm" data-act="miniaturas">Crear miniaturas que faltan (${D.docs.filter((d) => d.comunidad_id === CENTRAL && ["cuentos", "materiales", "matprofes"].includes(d.col) && d.data.asset && !d.data.thumb).length})</button></div>
    ${rec ? `<div class="row" style="gap:14px;flex-wrap:wrap;margin:6px 0"><label class="small"><b>Quién lo ve:</b> <select class="inp" id="recPara" aria-label="Quién ve los recursos que subas"><option value="materiales" ${ui.recPara !== "matprofes" ? "selected" : ""}>👧 Niños, familias y maestros</option><option value="matprofes" ${ui.recPara === "matprofes" ? "selected" : ""}>🧑‍🏫 Solo maestros</option></select></label>
      <label class="small"><input type="checkbox" id="recJunto" ${ui.recJunto ? "checked" : ""}> Subir los archivos elegidos como <b>un solo recurso</b> (un título con varios archivos)</label></div>` : ""}
    <label class="drop" id="drop" for="files"><b>Arrastra aquí los archivos o toca para elegirlos</b><span class="muted small">${ui.bib === "cuentos" ? "PDF de hasta 50 MB. Si el nombre es como \"Clase01-Cuento2-Título.pdf\" se ordenan por clase y cuento (Clase 1: 1 y 2, Clase 2: 3 y 4…). Si solo trae un número (\"N°12 - El arca de Noé.pdf\") se usa como número del cuento. Si ese número ya existe, se reemplaza." : "PDF, Word, PowerPoint, Excel, imágenes, audio o video de hasta 50 MB. El nombre del archivo será el título; puedes editarlo después. Para sumar archivos a un recurso que ya existe usa «+ Agregar archivo» en su fila."}</span>
      <input type="file" id="files" multiple accept="${ui.bib === "cuentos" ? "application/pdf,.pdf" : ACEPTA}" hidden><span class="btn" style="align-self:center;margin-top:6px">📎 Elegir archivos para subir</span></label>
    ${pg ? `<section class="card"><b>${pg.hecho < pg.total ? `${pg.txt || "Subiendo"} ${pg.hecho} de ${pg.total}…` : `Listo: ${pg.total - pg.errores.length} de ${pg.total} ${pg.txt ? "con miniatura" : "subidos"}`}</b><div class="prog"><i style="width:${(pg.hecho / pg.total) * 100}%"></i></div>${pg.errores.length ? `<p class="small" style="color:var(--rose)">${pg.errores.map(esc).join("<br>")}</p>` : ""}</section>` : ""}
    ${items.length ? `<div class="tbl"><table><thead><tr>${ui.bib === "cuentos" ? '<th class="num">N°</th>' : ""}<th></th><th>Título</th><th>Plan y sección</th><th>Libera desde</th><th>${rec ? "Archivos" : "Archivo"}</th><th>Subido</th><th></th></tr></thead><tbody>
    ${items.map((d, i) => `<tr>${ui.bib === "cuentos" ? `<td class="num"><div class="mover"><button class="flecha" data-mover="-1" data-id="${esc(d.id)}" ${i === 0 ? "disabled" : ""} aria-label="Subir ${esc(d.data.titulo || "cuento")}">▲</button><input class="inp" style="width:64px;text-align:right" type="number" data-edit="numero" data-id="${esc(d.id)}" value="${esc(d.data.numero ?? "")}" aria-label="Número"><button class="flecha" data-mover="1" data-id="${esc(d.id)}" ${i === items.length - 1 ? "disabled" : ""} aria-label="Bajar ${esc(d.data.titulo || "cuento")}">▼</button></div></td>` : ""}
      <td>${d.data.thumb ? `<img class="thumb" src="${esc(blobUrl(d.data.thumb))}" alt="" loading="lazy">` : '<span class="thumb vacio">PDF</span>'}</td>
      <td><input class="inp" style="width:100%;min-width:200px" data-edit="titulo" data-id="${esc(d.id)}" value="${esc(d.data.titulo || "")}" aria-label="Título">${ui.bib === "cuentos" ? `<input class="inp" style="width:100%;min-width:200px;margin-top:4px" data-edit="claseNombre" data-id="${esc(d.id)}" value="${esc(d.data.claseNombre || "")}" placeholder="${esc(claseDeCuentoP(d) ? "Sugerido: " + claseDeCuentoP(d) : "Clase / parábola (ej: El sembrador)")}" aria-label="Clase o parábola a la que corresponde">` : ""}</td>
      <td>${planSelect(`data-plan="${esc(d.id)}" aria-label="Plan que lo libera"`, d.data.plan)}<select class="inp" style="margin-top:4px" data-catp="${esc(d.id)}" aria-label="Sección de la Biblioteca" title="Sección de la Biblioteca">${CAT_PREMIUM.map(([k, n]) => `<option value="${k}" ${k === seccionDe(ui.bib, d.data.catPremium) ? "selected" : ""}>${n}</option>`).join("")}</select>${ui.bib === "cuentos" ? `<div><button class="link" data-preg="${esc(d.id)}">Preguntas (${(d.data.preguntas || []).length})</button></div>` : ""}${rec ? `<select class="inp" style="margin-top:4px" data-para="${esc(d.id)}" aria-label="Quién lo ve"><option value="materiales" ${d.col === "materiales" ? "selected" : ""}>👧 Todos</option><option value="matprofes" ${d.col === "matprofes" ? "selected" : ""}>🧑‍🏫 Solo maestros</option></select>` : ""}</td>
      <td><input class="inp" type="date" data-libdesde="${esc(d.id)}" value="${esc(d.data.libera_desde || "")}" aria-label="Liberar desde"></td>
      <td class="small">${rec ? archivosCelda(d) : d.data.asset ? `<a href="${esc(blobUrl(d.data.asset))}" target="_blank" rel="noopener">${esc(d.data.archivo || "Abrir")}</a> <span class="muted">${fmtMB(d.data.tamano)}</span>` : (d.data.url ? `<a href="${esc(d.data.url)}" target="_blank" rel="noopener">Enlace</a>` : "–")}</td>
      <td class="small">${fmtFecha(d.actualizado)}</td><td><button class="btn danger sm" data-borrar="${esc(d.id)}" data-col="${esc(d.col)}" data-com="${CENTRAL}">Eliminar</button></td></tr>
      ${ui.preg === d.id ? `<tr><td colspan="9"><div class="preg-ed"><label for="pregTxt"><b>Preguntas para después de leer "${esc(d.data.titulo || "")}"</b></label>
        <textarea class="inp" id="pregTxt" rows="6" placeholder="¿Quién encontró a la ovejita? | Sara | Simón | Mateo">${esc((d.data.preguntas || []).map((q) => [q.p, q.ok, ...(q.malas || [])].join(" | ")).join("\n"))}</textarea>
        <p class="muted small">Una pregunta por línea: pregunta | respuesta correcta | respuestas incorrectas (hasta 3), separadas por |</p>
        <div class="row"><button class="btn sm" data-guardarpreg="${esc(d.id)}">Guardar preguntas</button><button class="btn ghost sm" data-preg="">Cerrar</button></div></div></td></tr>` : ""}`).join("")}
    </tbody></table></div><p class="muted small">Los cambios de número o título se guardan al salir de la casilla.</p>` : `<p class="empty">Aún no hay ${ui.bib === "cuentos" ? "cuentos" : "recursos"} en la biblioteca central.</p>`}`;
  }
  function archivosCelda(d) {
    const as = archivosRec(d.data);
    return `<ol class="small" style="margin:0;padding-left:18px">${as.map((a, i) => `<li style="margin-bottom:3px"><a href="${esc(blobUrl(a.asset))}" target="_blank" rel="noopener">${esc(a.archivo || a.nombre || "Archivo " + (i + 1))}</a> <span class="muted">${fmtMB(a.tamano)}</span> ${as.length > 1 ? `<button class="link" data-quitarch="${esc(d.id)}" data-i="${i}" aria-label="Quitar ${esc(a.archivo || "archivo")}">Quitar</button>` : ""}</li>`).join("")}</ol>
      <label class="btn ghost sm" style="margin-top:4px">+ Agregar archivo<input type="file" multiple hidden accept="${ACEPTA}" data-addarch="${esc(d.id)}"></label>`;
  }

  function vModeracion() {
    const docs = D.docs.filter((d) => d.comunidad_id !== CENTRAL && MODERABLES.includes(d.col) && (!ui.modCol || d.col === ui.modCol) && (!ui.modCom || d.comunidad_id === ui.modCom))
      .sort((a, b) => (a.actualizado < b.actualizado ? 1 : -1)).slice(0, 300);
    return `<div class="head"><div><p class="eyebrow">Súper administrador</p><h1>Moderación</h1></div>
    <div class="row"><select class="inp" id="modCol" aria-label="Tipo de contenido"><option value="">Todo el contenido</option>${MODERABLES.map((k) => `<option value="${k}" ${ui.modCol === k ? "selected" : ""}>${COLN[k]}</option>`).join("")}</select>
    <select class="inp" id="modCom" aria-label="Congregación"><option value="">Todas las congregaciones</option>${congregaciones().map((c) => `<option value="${esc(c.id)}" ${ui.modCom === c.id ? "selected" : ""}>${esc(c.nombre)}</option>`).join("")}</select></div></div>
    <p class="muted small">Lo más reciente primero. Eliminar borra el contenido y su archivo para todos; no se puede deshacer.</p>
    ${docs.length ? `<div class="tbl"><table><thead><tr><th>Contenido</th><th>Tipo</th><th>Congregación</th><th>Fecha</th><th></th></tr></thead><tbody>
    ${docs.map((d) => `<tr><td><b>${esc(resumenDoc(d))}</b>${d.data.texto && d.data.titulo ? `<div class="small muted">${esc(String(d.data.texto).slice(0, 140))}</div>` : ""}${d.data.asset ? `<div class="small"><a href="${esc(blobUrl(d.data.asset))}" target="_blank" rel="noopener">Ver archivo</a></div>` : ""}${(d.data.fotos || []).length ? `<div class="small">${d.data.fotos.map((f, i) => `<a href="${esc(blobUrl(f))}" target="_blank" rel="noopener">Foto ${i + 1}</a>`).join(" · ")}</div>` : ""}</td>
      <td><span class="pill">${esc(COLN[d.col] || d.col)}</span></td><td class="small">${esc(nombreCom(d.comunidad_id))}</td><td class="small">${fmtFechaHora(d.actualizado)}</td>
      <td><button class="btn danger sm" data-borrar="${esc(d.id)}" data-col="${esc(d.col)}" data-com="${esc(d.comunidad_id)}">Eliminar</button></td></tr>`).join("")}
    </tbody></table></div>` : `<p class="empty">No hay contenido con esos filtros.</p>`}`;
  }

  /* ---------- acciones ---------- */
  async function borrarDoc(cid, col, id) {
    const d = D.docs.find((x) => x.comunidad_id === cid && x.col === col && x.id === id);
    const { error } = await sb.from("docs").delete().eq("comunidad_id", cid).eq("col", col).eq("id", id);
    if (error) throw error;
    const files = [...new Set([d && d.data.asset, d && d.data.thumb, ...((d && d.data.fotos) || []), ...(d && RECURSOS.includes(d.col) ? (d.data.archivos || []).map((a) => a && a.asset) : [])].filter(Boolean))];
    if (files.length) await sb.storage.from(BUCKET).remove(files);
    D.docs = D.docs.filter((x) => x !== d);
  }
  let PDFLIB = null;
  const cargarScript = (src) => new Promise((ok, mal) => { const t = document.createElement("script"); t.src = src; t.onload = ok; t.onerror = mal; document.head.appendChild(t); });
  async function pdfjs() { if (PDFLIB) return PDFLIB; const B = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/"; await cargarScript(B + "pdf.min.js"); await cargarScript(B + "pdf.worker.min.js"); PDFLIB = window.pdfjsLib; return PDFLIB; }
  async function miniatura(buf, ext) {
    try {
      if (buf instanceof Blob) buf = await buf.arrayBuffer();
      let c;
      if (ext === "pdf") { const lib = await pdfjs(); const doc = await lib.getDocument({ data: buf }).promise; const pg = await doc.getPage(1); const v0 = pg.getViewport({ scale: 1 }); const vp = pg.getViewport({ scale: 260 / v0.width });
        c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const cx = c.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: cx, viewport: vp }).promise; }
      else if (/^(png|jpe?g|gif|webp)$/.test(ext)) { const bm = await createImageBitmap(new Blob([buf])); c = document.createElement("canvas"); c.width = 260; c.height = Math.round(bm.height * 260 / bm.width); c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height); }
      else return null;
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.78)); if (!blob) return null;
      const path = CENTRAL + "/" + crypto.randomUUID() + ".jpg";
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      return error ? null : path;
    } catch (e) { console.warn("miniatura", e); return null; }
  }
  async function crearMiniaturas() {
    const faltan = D.docs.filter((d) => d.comunidad_id === CENTRAL && ["cuentos", "materiales", "matprofes"].includes(d.col) && d.data.asset && !d.data.thumb);
    if (!faltan.length) { toast("Todo el material ya tiene miniatura"); return; }
    ui.subida = { hecho: 0, total: faltan.length, errores: [], txt: "Creando miniaturas" }; render();
    for (const d of faltan) {
      try {
        const r = await fetch(blobUrl(d.data.asset)); if (!r.ok) throw new Error("no se pudo leer el archivo");
        const thumb = await miniatura(await r.arrayBuffer(), (d.data.asset.split(".").pop() || "").toLowerCase());
        if (thumb) { const data = { ...d.data, thumb }; const { error } = await sb.from("docs").update({ data }).eq("comunidad_id", CENTRAL).eq("col", d.col).eq("id", d.id); if (error) throw error; d.data = data; }
      } catch (e) { ui.subida.errores.push((d.data.titulo || d.id) + ": " + (e.message || e)); }
      ui.subida.hecho++; render();
    }
  }
  const TIPOS = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", mp4: "video/mp4", webm: "video/webm", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", mp3: "audio/mpeg", m4a: "audio/mp4", mov: "video/quicktime" };
  const ACEPTA = Object.keys(TIPOS).map((k) => "." + k).join(",");
  const MAXMB = 50;
  async function subir(files) {
    const todos = [...files];
    files = todos.filter((f) => TIPOS[(f.name.split(".").pop() || "").toLowerCase()] && (ui.bib !== "cuentos" || /\.pdf$/i.test(f.name)));
    if (!files.length) { toast("Esos archivos no se pueden subir aquí. " + (ui.bib === "cuentos" ? "Los cuentos deben ser PDF." : "Usa PDF, Word, PowerPoint, Excel, imagen, audio o video.")); return; }
    if (files.length < todos.length) toast((todos.length - files.length) + " archivo(s) se omitieron por formato");
    const colDest = ui.bib === "recursos" ? (ui.recPara === "matprofes" ? "matprofes" : "materiales") : ui.bib;
    if (ui.bib === "recursos" && ui.recJunto && files.length > 1) return subirRecursoJunto(files, colDest);
    ui.subida = { hecho: 0, total: files.length, errores: [] }; render();
    for (const f of files) {
      try {
        if (f.size > MAXMB * 1024 * 1024) throw new Error(`pesa más de ${MAXMB} MB`);
        const ext = f.name.split(".").pop().toLowerCase(); const path = CENTRAL + "/" + crypto.randomUUID() + "." + ext;
        const { error: e1 } = await sb.storage.from(BUCKET).upload(path, f, { contentType: TIPOS[ext], cacheControl: "31536000" });
        if (e1) throw e1;
        const thumb = await miniatura(f, ext);
        const base = f.name.replace(/\.[^.]+$/, "");
        let id, data;
        if (ui.bib === "cuentos") {
          // "Clase01-Cuento2-Título" → número correlativo: Clase 1 Cuento 1 = 1, Clase 1 Cuento 2 = 2, Clase 2 Cuento 1 = 3…
          const mc = base.match(/^\s*clase\s*[-_ ]*(\d+)\s*[-_ .]*\s*cuento\s*[-_ ]*(\d+)\s*[-_.:)]*\s*/i);
          let num, titulo, clase = null, parte = null;
          if (mc) { clase = parseInt(mc[1], 10); parte = parseInt(mc[2], 10); num = Math.max(0, clase - 1) * 2 + parte; titulo = base.slice(mc[0].length); }
          else { const m = base.match(/\d+/); num = m ? parseInt(m[0], 10) : (Math.max(0, ...docsDe(CENTRAL, "cuentos").map((d) => d.data.numero || 0)) + 1); titulo = base.replace(/^\s*(cuento)?\s*(n[°ºo.]*)?\s*[-_#]*\s*\d+\s*[-_.:)]*\s*/i, ""); }
          titulo = titulo.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim() || base;
          // se busca por número (las flechas ▲ ▼ pueden cambiar números sin cambiar el id)
          const cuentosC = D.docs.filter((d) => d.comunidad_id === CENTRAL && d.col === "cuentos");
          const prev = cuentosC.find((d) => d.data.numero === num);
          if (prev) id = prev.id; else { const base3 = "cuento-" + String(num).padStart(3, "0"); id = base3; for (let k = 2; cuentosC.some((d) => d.id === id); k++) id = base3 + "-" + k; }
          data = { ...(prev ? prev.data : {}), numero: num, titulo: mc || !(prev && prev.data.titulo) ? titulo : prev.data.titulo, asset: path, thumb, archivo: f.name, tamano: f.size, subido: new Date().toISOString().slice(0, 10) };
          if (mc) { data.clase = clase; data.parte = parte; }
          const viejos = prev ? [prev.data.asset, prev.data.thumb].filter(Boolean) : []; if (viejos.length) await sb.storage.from(BUCKET).remove(viejos);
        } else {
          id = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
          data = { titulo: base.replace(/[_-]+/g, " ").trim(), asset: path, thumb, archivo: f.name, tamano: f.size, fecha: new Date().toISOString().slice(0, 10) };
          if (RECURSOS.includes(colDest)) data.archivos = [{ nombre: data.titulo, archivo: f.name, asset: path, tamano: f.size }];
        }
        const { error: e2 } = await sb.from("docs").upsert({ comunidad_id: CENTRAL, col: colDest, id, data, actualizado: new Date().toISOString() });
        if (e2) throw e2;
        D.docs = D.docs.filter((d) => !(d.comunidad_id === CENTRAL && d.col === colDest && d.id === id));
        D.docs.push({ comunidad_id: CENTRAL, col: colDest, id, data, actualizado: new Date().toISOString() });
      } catch (e) { ui.subida.errores.push(f.name + ": " + (e.message || e)); }
      ui.subida.hecho++; render();
    }
  }
  /* varios archivos elegidos juntos → un solo recurso con un título */
  async function subirRecursoJunto(files, col) {
    ui.subida = { hecho: 0, total: files.length, errores: [] }; render();
    const as = []; let thumb = null;
    for (const f of files) {
      try { const { path, ext } = await subirArchivoCentral(f); if (!thumb) thumb = await miniatura(f, ext); as.push({ nombre: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim(), archivo: f.name, asset: path, tamano: f.size }); }
      catch (e) { ui.subida.errores.push(f.name + ": " + (e.message || e)); }
      ui.subida.hecho++; render();
    }
    if (!as.length) return;
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
    const data = conArchivos({ titulo: as[0].nombre, thumb, fecha: new Date().toISOString().slice(0, 10) }, as);
    const ahora = new Date().toISOString();
    const { error } = await sb.from("docs").upsert({ comunidad_id: CENTRAL, col, id, data, actualizado: ahora }); if (error) { err(error); return; }
    D.docs.push({ comunidad_id: CENTRAL, col, id, data, actualizado: ahora }); toast("Recurso creado con " + as.length + " archivos. Cámbiale el título si quieres."); render();
  }
  async function guardarRecurso(d, data) {
    const ahora = new Date().toISOString();
    const { error } = await sb.from("docs").update({ data, actualizado: ahora }).eq("comunidad_id", CENTRAL).eq("col", d.col).eq("id", d.id); if (error) throw error;
    d.data = data; d.actualizado = ahora;
  }
  async function agregarArchivosRecurso(d, files) {
    ui.subida = { hecho: 0, total: files.length, errores: [] }; render();
    const as = archivosRec(d.data).slice(); let thumb = d.data.thumb || null;
    for (const f of files) {
      try { const { path, ext } = await subirArchivoCentral(f); if (!thumb) thumb = await miniatura(f, ext); as.push({ nombre: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim(), archivo: f.name, asset: path, tamano: f.size }); }
      catch (e) { ui.subida.errores.push(f.name + ": " + (e.message || e)); }
      ui.subida.hecho++; render();
    }
    await guardarRecurso(d, conArchivos({ ...d.data, thumb }, as)); toast("Archivos agregados a «" + (d.data.titulo || "recurso") + "»"); render();
  }
  function csv() {
    const rows = [["Nombre", "Correo", "Congregaciones", "Registro", "Último ingreso", "Estado"]].concat(D.usuarios.map((u) => [u.nombre || "", u.email || "", (u.comunidades || []).map((c) => c.nombre + " (" + (ROLN[c.rol] || c.rol) + ")").join("; "), fmtFecha(u.creado), fmtFechaHora(u.ultimo_ingreso), u.suspendido ? "Suspendido" : "Activo"]));
    const txt = "﻿" + rows.map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(";")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" }));
    a.download = "usuarios-eterno-pacto-kids-" + new Date().toISOString().slice(0, 10) + ".csv"; document.body.appendChild(a); a.click(); a.remove();
  }

  const act0 = (b) => b.dataset.act || "";
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button,tr[data-com]"); if (!b) return;
    try {
      if (b.dataset.tab) { ui.tab = b.dataset.tab; ui.com = null; ui.buscar = ""; render(); window.scrollTo(0, 0); return; }
      if (b.dataset.com && b.tagName === "TR") { ui.com = b.dataset.com; render(); window.scrollTo(0, 0); return; }
      if (b.dataset.quitarch) {
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Quitar?"; return; }
        const d = docBib(b.dataset.quitarch); if (!d) return; const as = archivosRec(d.data).slice(); const [q] = as.splice(Number(b.dataset.i), 1); if (!q || !as.length) return;
        await guardarRecurso(d, conArchivos(d.data, as)); if (q.asset) await sb.storage.from(BUCKET).remove([q.asset]); toast("Archivo quitado"); render(); return;
      }
      if (b.dataset.bib) { ui.bib = b.dataset.bib; ui.subida = null; ui.maestra = null; ui.ficha = null; render(); return; }
      if (b.dataset.mover) {
        // ▲ ▼ en Cuentos: intercambia el número con el cuento vecino
        const dir = Number(b.dataset.mover); const arr = docsDe(CENTRAL, "cuentos").sort((x, y) => (x.data.numero || 0) - (y.data.numero || 0));
        const i = arr.findIndex((x) => x.id === b.dataset.id); const j = i + dir; if (i < 0 || j < 0 || j >= arr.length) return;
        const A = arr[i], B = arr[j]; let na = B.data.numero, nb = A.data.numero; if (na === nb) na = (Number(nb) || 0) + dir;
        const dA = { ...A.data, numero: na }, dB = { ...B.data, numero: nb }; const ahora = new Date().toISOString();
        b.disabled = true;
        const [r1, r2] = await Promise.all([
          sb.from("docs").update({ data: dA, actualizado: ahora }).eq("comunidad_id", CENTRAL).eq("col", "cuentos").eq("id", A.id),
          sb.from("docs").update({ data: dB, actualizado: ahora }).eq("comunidad_id", CENTRAL).eq("col", "cuentos").eq("id", B.id)]);
        if (r1.error || r2.error) { render(); throw (r1.error || r2.error); }
        A.data = dA; B.data = dB; A.actualizado = ahora; B.actualizado = ahora; render();
        const f = document.querySelector(`[data-mover="${dir}"][data-id="${CSS.escape(A.id)}"]`); if (f && !f.disabled) f.focus();
        return;
      }
      if (act0(b) === "nuevaMaestra") {
        const ms = docsDe(CENTRAL, "maestras"); const n = Math.max(0, ...ms.map((m) => Number(m.data.numero) || 0)) + 1; const usados = new Set(ms.map((m) => m.id)); let id = "clase-" + String(n).padStart(3, "0"); for (let k = 2; usados.has(id); k++) id = "clase-" + String(n).padStart(3, "0") + "-" + k;
        const data = { numero: n, titulo: "Nueva clase", archivos: [], plan: "gratis" };
        let { error } = await sb.from("docs").insert({ comunidad_id: CENTRAL, col: "maestras", id, data, actualizado: new Date().toISOString() });
        if (error && error.code === "23505") { id = "clase-" + String(n).padStart(3, "0") + "-" + Date.now().toString(36); ({ error } = await sb.from("docs").insert({ comunidad_id: CENTRAL, col: "maestras", id, data, actualizado: new Date().toISOString() })); }
        if (error) throw error;
        D.docs.push({ comunidad_id: CENTRAL, col: "maestras", id, data, actualizado: new Date().toISOString() }); ui.maestra = id; render(); return;
      }
      if (act0(b) === "copiarCodigo") {
        const txt = `¡Gracias por tu abono a Eterno Pacto KIDS! 💛\n\nTu código Premium es: ${PREM.nuevo}\n\nPara activarlo: entra a la app → Recursos → ⭐ Premium → «Tengo un código».\n\nCon tu aporte seguimos creando material para los niños. ¡Dios te bendiga!`;
        try { await navigator.clipboard.writeText(txt); toast("Mensaje copiado: pégalo en tu correo"); } catch (e) { toast(PREM.nuevo); } return;
      }
      if (act0(b) === "nuevaFicha") {
        const col = ui.bib, items = docsDe(CENTRAL, col); const orden = Math.max(0, ...items.map((m) => Number(m.data.orden) || 0)) + 1;
        const id = (col === "biblicos" ? "personaje-" : "cuadro-") + Date.now().toString(36);
        const data = col === "biblicos" ? { nombre: "Nuevo personaje", orden, citas: [], fotos: [], plan: "gratis" } : { titulo: "Nuevo cuadro", orden, icono: "semilla", plan: "gratis" };
        const ahora = new Date().toISOString(); const { error } = await sb.from("docs").insert({ comunidad_id: CENTRAL, col, id, data, actualizado: ahora }); if (error) throw error;
        D.docs.push({ comunidad_id: CENTRAL, col, id, data, actualizado: ahora }); ui.ficha = id; render(); window.scrollTo(0, 0); return;
      }
      if (act0(b) === "editLamina") { ui.ficha = Number(b.dataset.n); render(); window.scrollTo(0, 0); return; }
      if (act0(b) === "quitarImgLamina") { const d = lamDoc(ui.ficha); if (!d) return; const viejo = d.data.img; const data = { ...d.data }; delete data.img;
        const { error } = await sb.from("docs").update({ data, actualizado: new Date().toISOString() }).eq("comunidad_id", CENTRAL).eq("col", "laminas").eq("id", d.id); if (error) throw error;
        d.data = data; if (viejo) await sb.storage.from(BUCKET).remove([viejo]); toast("Imagen quitada"); render(); return; }
      if (act0(b) === "editFicha") { ui.ficha = b.dataset.id; render(); window.scrollTo(0, 0); return; }
      if (act0(b) === "cerrarFicha") { ui.ficha = null; render(); return; }
      if (act0(b) === "borrarFicha") {
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Eliminar? Desaparece de todas las congregaciones"; return; }
        const d = fichaActual(); const fotos = (d && d.data.fotos) || [];
        await borrarDoc(CENTRAL, ui.bib, b.dataset.id); if (fotos.length) await sb.storage.from(BUCKET).remove(fotos);
        ui.ficha = null; toast("Eliminado"); render(); return;
      }
      if (act0(b) === "quitarImgCuadro") {
        const d = fichaActual(); if (!d) return; const viejo = d.data.img; const data = { ...d.data }; delete data.img;
        await guardarFicha(d, data); if (viejo) await sb.storage.from(BUCKET).remove([viejo]); toast("Imagen quitada"); render(); return;
      }
      if (act0(b) === "quitarFotoFicha") {
        const d = fichaActual(); if (!d) return; const fotos = (d.data.fotos || []).slice(); const [f] = fotos.splice(Number(b.dataset.i), 1);
        await guardarFicha(d, { ...d.data, fotos }); if (f) await sb.storage.from(BUCKET).remove([f]); toast("Foto quitada"); render(); return;
      }
      if (act0(b) === "editMaestra") { ui.maestra = b.dataset.id; ui.subida = null; render(); window.scrollTo(0, 0); return; }
      if (act0(b) === "cerrarMaestra") { ui.maestra = null; ui.subida = null; render(); return; }
      if (act0(b) === "borrarMaestra") {
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Eliminar? (las congregaciones conservan sus copias)"; return; }
        await borrarDoc(CENTRAL, "maestras", b.dataset.id); ui.maestra = null; toast("Clase eliminada"); render(); return;
      }
      if (b.dataset.amov !== undefined || b.dataset.aborrar !== undefined) {
        const d = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "maestras" && x.id === ui.maestra); if (!d) return;
        const as = (d.data.archivos || []).slice();
        if (b.dataset.aborrar !== undefined) { if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Quitar?"; return; } as.splice(Number(b.dataset.aborrar), 1); }
        else { const i = Number(b.dataset.amov), j = i + Number(b.dataset.d); if (j < 0 || j >= as.length) return; [as[i], as[j]] = [as[j], as[i]]; }
        await guardarMaestra(d, { ...d.data, archivos: as }); render(); return;
      }
      if (b.dataset.preg !== undefined) { ui.preg = b.dataset.preg || null; render(); return; }
      if (b.dataset.guardarpreg) {
        const d = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "cuentos" && x.id === b.dataset.guardarpreg); if (!d) return;
        const preguntas = $("#pregTxt").value.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((a) => a.length >= 3 && a[0] && a[1]).map((a) => ({ p: a[0].slice(0, 200), ok: a[1].slice(0, 100), malas: a.slice(2).filter(Boolean).slice(0, 3).map((x) => x.slice(0, 100)) }));
        const data = { ...d.data, preguntas };
        const { error } = await sb.from("docs").update({ data, actualizado: new Date().toISOString() }).eq("comunidad_id", CENTRAL).eq("col", "cuentos").eq("id", d.id); if (error) throw error;
        d.data = data; ui.preg = null; toast(preguntas.length + " preguntas guardadas"); render(); return;
      }
      if (b.dataset.sol) {
        const x = D.solicitudes.find((y) => y.id === b.dataset.sol); if (!x) return;
        if (b.dataset.v === "aprobar") { const { error } = await sb.from("excepciones").upsert({ comunidad_id: x.comunidad_id, col: x.col, doc_id: x.doc_id, liberado: true, desde: null }); if (error) throw error;
          D.excepciones = D.excepciones.filter((e) => !(e.comunidad_id === x.comunidad_id && e.col === x.col && e.doc_id === x.doc_id)).concat([{ comunidad_id: x.comunidad_id, col: x.col, doc_id: x.doc_id, liberado: true }]); }
        const estado = b.dataset.v === "aprobar" ? "aprobada" : "rechazada";
        const { error } = await sb.from("solicitudes").update({ estado, respondido: new Date().toISOString() }).eq("id", x.id); if (error) throw error;
        x.estado = estado; toast(estado === "aprobada" ? "Material liberado para " + nombreCom(x.comunidad_id) : "Solicitud rechazada"); render(); return;
      }
      if (b.dataset.matcol) { ui.matCol = b.dataset.matcol; render(); return; }
      if (b.dataset.borrarforo) {
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Eliminar con sus temas?"; return; }
        const { error } = await sb.from("foros").delete().eq("id", b.dataset.borrarforo); if (error) throw error;
        D.foros = D.foros.filter((f) => f.id !== b.dataset.borrarforo && f.padre_id !== b.dataset.borrarforo); toast("Foro eliminado"); render(); return;
      }
      if (b.dataset.msg) {
        const id = b.dataset.msg, v = b.dataset.v;
        if (v === "borrar") { if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Seguro?"; return; } const { error } = await sb.from("mensajes").delete().eq("id", id); if (error) throw error; }
        else { const { error } = await sb.from("mensajes").update({ estado: v, reportes: 0 }).eq("id", id); if (error) throw error; }
        D.mensajes = D.mensajes.filter((m) => m.id !== id); toast(v === "publicado" ? "Mensaje aprobado" : v === "oculto" ? "Mensaje ocultado" : "Mensaje eliminado"); render(); return;
      }
      const act = b.dataset.act;
      if (act === "volverCom") { ui.com = null; render(); return; }
      if (act === "moderarCom") { ui.tab = "moderacion"; ui.modCom = b.dataset.id; ui.com = null; render(); return; }
      if (act === "csv") { csv(); return; }
      if (act === "miniaturas") { crearMiniaturas(); return; }
      if (act === "nombresParabola") {
        const xs = docsDe(CENTRAL, "cuentos").filter((d) => !d.data.claseNombre && claseDeCuentoP(d)); b.disabled = true; let ok = 0;
        for (const d of xs) { const data = { ...d.data, claseNombre: claseDeCuentoP(d) }; const { error } = await sb.from("docs").update({ data, actualizado: new Date().toISOString() }).eq("comunidad_id", CENTRAL).eq("col", "cuentos").eq("id", d.id); if (!error) { d.data = data; ok++; } }
        toast(`Listo: ${ok} cuentos con su parábola`); render(); return; }
      if (act === "verCom") { ui.tab = "congregaciones"; ui.com = b.dataset.id; render(); window.scrollTo(0, 0); return; }
      if (b.dataset.quitar) {
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Seguro?"; return; }
        const { error } = await sb.rpc("quitar_miembro", { p_comunidad: ui.com, p_user: b.dataset.quitar }); if (error) throw error;
        D.miembros = D.miembros.filter((m) => !(m.comunidad_id === ui.com && m.user_id === b.dataset.quitar)); toast("Miembro quitado"); render(); return;
      }
      if (b.dataset.susp) {
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = b.dataset.v === "1" ? "¿Suspender?" : "¿Reactivar?"; return; }
        const v = b.dataset.v === "1"; const { error } = await sb.rpc("super_suspender", { p_user: b.dataset.susp, p_valor: v }); if (error) throw error;
        const u = usuario(b.dataset.susp); if (u) u.suspendido = v; toast(v ? "Cuenta suspendida" : "Cuenta reactivada"); render(); return;
      }
      if (b.dataset.borrar) {
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Eliminar?"; return; }
        b.disabled = true; await borrarDoc(b.dataset.com, b.dataset.col, b.dataset.borrar); toast("Eliminado"); render(); return;
      }
    } catch (x) { err(x); }
  });
  document.addEventListener("keydown", (e) => { const t = e.target; if (e.key === "Enter" && t.matches && t.matches("tr[data-com]")) t.click(); });
  document.addEventListener("input", (e) => {
    if (e.target.id === "buscar") { ui.buscar = e.target.value; const pos = e.target.selectionStart; render(); const n = $("#buscar"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
  });
  document.addEventListener("change", async (e) => {
    const t = e.target;
    try {
      if (t.id === "files") { const fs = [...t.files]; t.value = ""; subir(fs); return; }
      if (t.id === "recPara") { ui.recPara = t.value; return; }
      if (t.id === "recJunto") { ui.recJunto = t.checked; return; }
      if (t.dataset.addarch) { const fs = [...t.files]; t.value = ""; const d = docBib(t.dataset.addarch); if (d && fs.length) await agregarArchivosRecurso(d, fs); return; }
      if (t.dataset.para) {
        const d = docBib(t.dataset.para); if (!d || d.col === t.value) return; const ahora = new Date().toISOString();
        const { error } = await sb.from("docs").upsert({ comunidad_id: CENTRAL, col: t.value, id: d.id, data: d.data, actualizado: ahora }); if (error) throw error;
        const { error: e2 } = await sb.from("docs").delete().eq("comunidad_id", CENTRAL).eq("col", d.col).eq("id", d.id); if (e2) throw e2;
        d.col = t.value; d.actualizado = ahora; toast(t.value === "matprofes" ? "Ahora solo lo ven maestros" : "Ahora lo ven niños, familias y maestros"); render(); return;
      }
      if (t.id === "mFiles") { const fs = [...t.files]; t.value = ""; subirArchivosMaestra(fs); return; }
      if (t.id === "mPortada") {
        const f = t.files[0]; t.value = ""; if (!f) return; const d = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "maestras" && x.id === ui.maestra); if (!d) return;
        toast("Subiendo portada…"); const { path } = await subirArchivoCentral(f); const mini = await miniatura(f, (f.name.split(".").pop() || "").toLowerCase());
        await guardarMaestra(d, { ...d.data, portada: path, portadaMini: mini || path }); toast("Portada actualizada"); render(); return;
      }
      if (t.dataset.anombre !== undefined || t.dataset.aver !== undefined) {
        const d = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "maestras" && x.id === ui.maestra); if (!d) return;
        const as = (d.data.archivos || []).map((a) => ({ ...a, ninos: verNinos(a), maestros: verMaestros(a) })); const i = Number(t.dataset.anombre ?? t.dataset.aver);
        if (t.dataset.anombre !== undefined) as[i].nombre = t.value.trim(); else { as[i][t.dataset.k] = t.checked; if (!as[i].ninos && !as[i].maestros) { as[i].maestros = true; toast("Al menos un grupo debe verlo"); } delete as[i].para; }
        await guardarMaestra(d, { ...d.data, archivos: as }); toast("Guardado"); return;
      }
      if (t.id === "lFiles") { const fs = [...t.files]; t.value = ""; subirLaminas(fs); return; }
      if (t.id === "lFoto") {
        const f = t.files[0]; t.value = ""; if (!f) return; const n = ui.ficha; const viejo = lamDoc(n) && lamDoc(n).data.img;
        toast("Subiendo lámina…"); const { path } = await subirArchivoCentral(f); await guardarLamina(n, { img: path });
        if (viejo) await sb.storage.from(BUCKET).remove([viejo]); toast("Lámina " + n + " lista"); render(); return;
      }
      if (t.id === "fCuadro") {
        const f = t.files[0]; t.value = ""; if (!f) return; const d = fichaActual(); if (!d) return;
        if (!/^image\//.test(f.type)) { toast("Elige una imagen (PNG, JPG o WEBP)"); return; }
        toast("Subiendo imagen…"); const viejo = d.data.img; const { path } = await subirArchivoCentral(f);
        await guardarFicha(d, { ...d.data, img: path }); if (viejo) await sb.storage.from(BUCKET).remove([viejo]); toast("Imagen del cuadro lista"); render(); return;
      }
      if (t.id === "fFoto") {
        const f = t.files[0]; t.value = ""; if (!f) return; const d = fichaActual(); if (!d) return;
        if (!/^image\//.test(f.type)) { toast("Elige una imagen (PNG, JPG o WEBP)"); return; }
        toast("Subiendo foto…"); const { path } = await subirArchivoCentral(f);
        await guardarFicha(d, { ...d.data, fotos: (d.data.fotos || []).concat([path]).slice(0, 2) }); toast("Foto agregada"); render(); return;
      }
      if (t.dataset.fplan) {
        const d = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === ui.bib && x.id === t.dataset.fplan); if (!d) return;
        await guardarFicha(d, { ...d.data, plan: t.value }); toast("Plan: " + planNombre(t.value)); return;
      }
      if (t.dataset.mplan) {
        const d = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "maestras" && x.id === t.dataset.mplan); if (!d) return;
        await guardarMaestra(d, { ...d.data, plan: t.value }); toast("Plan: " + planNombre(t.value)); return;
      }
      if (t.id === "foroCom") { ui.foroCom = t.value; render(); return; }
      if (t.dataset.vence) {
        const { error } = await sb.rpc("super_set_vence", { p_comunidad: t.dataset.vence, p_hasta: t.value || null }); if (error) throw error;
        D.comunidades.find((c) => c.id === t.dataset.vence).plan_hasta = t.value || null; toast(t.value ? "Vencimiento guardado" : "Sin vencimiento"); render(); return;
      }
      if (t.dataset.libdesde) {
        const d = docBib(t.dataset.libdesde); if (!d) return;
        const data = { ...d.data }; if (t.value) data.libera_desde = t.value; else delete data.libera_desde;
        const { error } = await sb.from("docs").update({ data, actualizado: new Date().toISOString() }).eq("comunidad_id", CENTRAL).eq("col", d.col).eq("id", d.id); if (error) throw error;
        d.data = data; toast(t.value ? "Se liberará el " + t.value.split("-").reverse().join("-") : "Sin fecha de liberación"); return;
      }
      if (t.dataset.excdesde) {
        const e = excepcion(ui.com, t.dataset.col, t.dataset.excdesde); if (!e) return;
        const { error } = await sb.from("excepciones").update({ desde: t.value || null }).match({ comunidad_id: ui.com, col: t.dataset.col, doc_id: t.dataset.excdesde }); if (error) throw error;
        e.desde = t.value || null; toast("Fecha guardada"); render(); return;
      }
      if (t.dataset.plancom) {
        const { error } = await sb.rpc("super_set_plan", { p_comunidad: t.dataset.plancom, p_plan: t.value }); if (error) throw error;
        D.comunidades.find((c) => c.id === t.dataset.plancom).plan_id = t.value; toast("Permiso actualizado: " + planNombre(t.value)); render(); return;
      }
      if (t.dataset.plann) {
        const v = t.value.trim(); if (t.dataset.k === "nombre" && v.length < 2) { toast("Escribe un nombre"); render(); return; }
        const { error } = await sb.from("planes").update({ [t.dataset.k]: v || null }).eq("id", t.dataset.plann); if (error) throw error;
        const pl = D.planes.find((x) => x.id === t.dataset.plann); if (pl) pl[t.dataset.k] = v; toast("Guardado"); return;
      }
      if (t.id === "planCom") {
        const { error } = await sb.rpc("super_set_plan", { p_comunidad: ui.com, p_plan: t.value }); if (error) throw error;
        D.comunidades.find((c) => c.id === ui.com).plan_id = t.value; toast("Plan actualizado a " + planNombre(t.value)); render(); return;
      }
      if (t.dataset.exc) {
        const k = { comunidad_id: ui.com, col: t.dataset.col, doc_id: t.dataset.exc };
        if (t.value === "") { const { error } = await sb.from("excepciones").delete().match(k); if (error) throw error; D.excepciones = D.excepciones.filter((e) => !(e.comunidad_id === k.comunidad_id && e.col === k.col && e.doc_id === k.doc_id)); }
        else { const row = { ...k, liberado: t.value === "1" }; const { error } = await sb.from("excepciones").upsert(row); if (error) throw error; D.excepciones = D.excepciones.filter((e) => !(e.comunidad_id === k.comunidad_id && e.col === k.col && e.doc_id === k.doc_id)).concat([row]); }
        toast("Acceso actualizado"); render(); return;
      }
      if (t.dataset.plan) {
        const d = docBib(t.dataset.plan); if (!d) return;
        const data = { ...d.data, plan: t.value };
        const { error } = await sb.from("docs").update({ data, actualizado: new Date().toISOString() }).eq("comunidad_id", CENTRAL).eq("col", d.col).eq("id", d.id);
        if (error) throw error; d.data = data; toast("Plan del material: " + planNombre(t.value)); render(); return;
      }
      if (t.dataset.catp) {
        const d = docBib(t.dataset.catp); if (!d) return;
        const data = { ...d.data, catPremium: t.value };
        const { error } = await sb.from("docs").update({ data, actualizado: new Date().toISOString() }).eq("comunidad_id", CENTRAL).eq("col", d.col).eq("id", d.id);
        if (error) throw error; d.data = data; toast("Sección: " + (CAT_PREMIUM.find(([k]) => k === t.value) || ["", ""])[1]); return;
      }
      if (t.dataset.foro) {
        const v = t.dataset.k === "ninos" ? t.value === "true" : t.value;
        const { error } = await sb.from("foros").update({ [t.dataset.k]: v }).eq("id", t.dataset.foro); if (error) throw error;
        const f = D.foros.find((x) => x.id === t.dataset.foro); if (f) f[t.dataset.k] = v; toast("Foro actualizado"); return;
      }
      if (t.id === "modCol") { ui.modCol = t.value; render(); return; }
      if (t.id === "modCom") { ui.modCom = t.value; render(); return; }
      if (t.dataset.rol) {
        const { error } = await sb.rpc("cambiar_rol", { p_comunidad: ui.com, p_user: t.dataset.rol, p_rol: t.value });
        if (error) { err(error); render(); return; }
        const m = D.miembros.find((x) => x.comunidad_id === ui.com && x.user_id === t.dataset.rol); if (m) m.rol = t.value; toast("Rol actualizado"); return;
      }
      if (t.dataset.edit) {
        const d = docBib(t.dataset.id); if (!d) return;
        const data = { ...d.data, [t.dataset.edit]: t.dataset.edit === "numero" ? Number(t.value) : t.value.trim() };
        const { error } = await sb.from("docs").update({ data, actualizado: new Date().toISOString() }).eq("comunidad_id", CENTRAL).eq("col", d.col).eq("id", d.id);
        if (error) throw error; d.data = data; toast("Guardado"); return;
      }
    } catch (x) { err(x); }
  });
  document.addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target;
    try {
      if (f.id === "fCom") {
        const upd = { nombre: $("#cNom").value.trim(), ciudad: $("#cCiu").value.trim() || null, region: $("#cReg").value.trim() || null, pais: $("#cPai").value.trim() || null };
        if (upd.nombre.length < 2) return toast("Escribe el nombre de la congregación");
        const { error } = await sb.from("comunidades").update(upd).eq("id", ui.com); if (error) throw error;
        Object.assign(D.comunidades.find((c) => c.id === ui.com), upd); toast("Datos guardados"); render(); return;
      }
      if (f.id === "fMaestra") {
        const d = D.docs.find((x) => x.comunidad_id === CENTRAL && x.col === "maestras" && x.id === ui.maestra); if (!d) return;
        const data = { ...d.data }; CAMPOS_M.forEach(([k, , t]) => { const v = $("#m_" + k).value; data[k] = t === "number" ? Number(v) || null : v.trim(); });
        if (!data.titulo) return toast("Escribe el título");
        await guardarMaestra(d, data); toast("Clase guardada"); render(); return;
      }
      if (f.id === "fLamina") {
        await guardarLamina(ui.ficha, { nombre: $("#l_nombre").value.trim(), cita: $("#l_cita").value.trim(), biblico: $("#l_biblico").value || null, frase: $("#l_frase").value.trim(), quien: $("#l_quien").value.trim(), leer: $("#l_leer").value.trim(), recordamos: $("#l_recordamos").value.trim(), valor: $("#l_valor").value.trim(), sabias: $("#l_sabias").value.trim(), aprendo: $("#l_aprendo").value.trim() });
        toast("Lámina " + ui.ficha + " guardada"); if (ui.ficha < LAM_TOTAL) ui.ficha++; render(); window.scrollTo(0, 0); return;
      }
      if (f.id === "fCodigo") {
        const { data, error } = await sb.rpc("super_crear_codigo_premium", { p_dias: Number($("#cDias").value), p_nota: $("#cNota").value.trim() || null });
        if (error) throw error; PREM.nuevo = data; toast("Código creado"); await cargarPremiumAdm(); return;
      }
      if (f.id === "fPremCorreo") {
        const { data, error } = await sb.rpc("super_premium_por_correo", { p_email: $("#pEmail").value.trim(), p_dias: Number($("#pDias").value) });
        if (error) throw error; toast("Premium activo hasta " + data); await cargarPremiumAdm(); return;
      }
      if (f.id === "fFicha") {
        const d = fichaActual(); if (!d) return; const data = { ...d.data };
        FICHA[ui.bib].campos.forEach(([k, , t]) => { const v = $("#f_" + k).value; data[k] = t === "number" ? (Number(v) || null) : v.trim(); });
        if (ui.bib === "biblicos") { data.citas = citasDe(data.citasTxt); delete data.citasTxt; if (!data.nombre) return toast("Escribe el nombre"); }
        else if (!data.titulo) return toast("Escribe el título de la parábola");
        await guardarFicha(d, data); toast("Guardado"); render(); return;
      }
      if (f.id === "fForo") {
        const nombre = $("#foroNom").value.trim(); if (nombre.length < 2) return toast("Escribe el nombre del foro");
        const padre = $("#foroPadre").value || null; const pf = padre && D.foros.find((x) => x.id === padre);
        const row = { comunidad_id: ui.foroCom || null, padre_id: padre, nombre, lectura: pf ? pf.lectura : (ui.foroCom ? "miembros" : "todos"), escritura: pf ? pf.escritura : (ui.foroCom ? "miembros" : "todos"), ninos: pf ? pf.ninos : false, orden: D.foros.length + 1 };
        const { data, error } = await sb.from("foros").insert(row).select().single(); if (error) throw error;
        D.foros.push(data); toast("Foro creado"); render(); return;
      }
      if (f.id === "fAdd") {
        const email = $("#addEmail").value.trim().toLowerCase(); const u = D.usuarios.find((x) => (x.email || "").toLowerCase() === email);
        if (!u) return toast("No hay un usuario registrado con ese correo");
        const rol = $("#addRol").value; const { error } = await sb.rpc("super_agregar_miembro", { p_comunidad: ui.com, p_user: u.user_id, p_rol: rol }); if (error) throw error;
        D.miembros = D.miembros.filter((m) => !(m.comunidad_id === ui.com && m.user_id === u.user_id)); D.miembros.push({ comunidad_id: ui.com, user_id: u.user_id, rol, creado: new Date().toISOString() });
        toast("Miembro agregado"); render(); return;
      }
      if (f.id === "fDel") {
        const c = D.comunidades.find((x) => x.id === ui.com);
        if ($("#delNom").value.trim() !== c.nombre) return toast("El nombre no coincide");
        const archivos = docsDe(c.id).flatMap((d) => [d.data.asset, ...(d.data.fotos || [])]).filter(Boolean);
        const { error } = await sb.from("comunidades").delete().eq("id", c.id); if (error) throw error;
        if (archivos.length) await sb.storage.from(BUCKET).remove(archivos);
        D.comunidades = D.comunidades.filter((x) => x.id !== c.id); D.docs = D.docs.filter((d) => d.comunidad_id !== c.id); D.miembros = D.miembros.filter((m) => m.comunidad_id !== c.id);
        ui.com = null; toast("Congregación eliminada"); render(); return;
      }
    } catch (x) { err(x); }
  });
  ["dragover", "dragenter"].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); const d = e.target.closest && e.target.closest(".drop"); document.querySelectorAll(".drop.over").forEach((x) => { if (x !== d) x.classList.remove("over"); }); if (d) { d.classList.add("over"); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; } }));
  document.addEventListener("dragleave", (e) => { const d = e.target.closest && e.target.closest("#drop"); if (d) d.classList.remove("over"); });
  document.addEventListener("drop", (e) => {
    e.preventDefault(); document.querySelectorAll(".drop.over").forEach((x) => x.classList.remove("over"));
    const d = e.target.closest && e.target.closest(".drop"); if (!d) { toast("Suelta los archivos dentro del recuadro punteado"); return; }
    const fs = [...((e.dataTransfer && e.dataTransfer.files) || [])];
    if (!fs.length) { toast("No llegó ningún archivo. Si lo arrastras desde un correo o WhatsApp, guárdalo primero en tu computador o usa el botón."); return; }
    if (d.id === "dropM") subirArchivosMaestra(fs); else if (d.id === "dropL") subirLaminas(fs); else subir(fs);
  });
  $("#recargar").addEventListener("click", cargar);
  $("#salir").addEventListener("click", async () => { await sb.auth.signOut(); location.href = "/"; });
  iniciar();
})();
