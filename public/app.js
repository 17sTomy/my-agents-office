"use strict";
// La vista desde disco conserva la demostración, el servidor conecta agentes reales.
const $ = (id) => document.getElementById(id);
const canvas = $("office-canvas");

const SERVER = location.protocol.startsWith("http");
async function api(path, opts = {}) {
  const r = await fetch(path, opts).catch(() => {
    throw new Error("Se perdió la conexión con Mi Oficina.");
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.ok) throw new Error(j?.error || "El servidor no pudo completar la solicitud.");
  return j;
}
function post(path, data) {
  return api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
}
// Proyectos de ejemplo solo en modo demo (index.html desde disco).
const PROJECTS = {
  "oficina-app": { label: "oficina-app (ejemplo)", files: {
    "index.html": "<h1>Hola</h1>", "app.js": "console.log('demo');",
    "src/util.ts": "export const x = 1;",
  }},
  docs: { label: "docs (ejemplo)", files: { "README.md": "# Demo\nSolo lectura." } },
};

const STATE_LABELS = { libre: "disponible", leyendo: "leyendo", editando: "editando",
  ejecutando: "ejecutando", a_full: "a full", cafe: "tomando café", descansando: "descansando",
  esperando: "esperando", pausado: "sin resultado", fallido: "falló", cola: "en cola", fin: "finalizado" };

const sessions = new Map(); // colección por ID
let office = { closed: false, transition: "", qwenOnline: false };
let connection = SERVER ? "Conectando" : "Demo";
let powerRequest = "";
let noticeTimer;
let looks = new Map();
let teamSignature = "";
function onFloor(agent) {
  return !SERVER || agent.coordinator || (!office.closed && (agent.present || agent.running));
}
function caller(agent) {
  return sessions.get(agent?.parentId || agent?.assignedBy);
}
function origin(agent) {
  const owner = caller(agent);
  if (agent?.parentId) return owner ? "Subagente de " + owner.name : "Subagente";
  if (agent?.assignedBy) return owner ? "Pedido de " + owner.name : "Tarea delegada";
  return "";
}
function taskPreview(agent) {
  return agent?.assignment?.slice(0, 180).replace(/\s+/g, " ").trim() || "";
}
function workStatus(agent) {
  const status = agent.activity || STATE_LABELS[agent.state];
  return [status, agent.running && agent.file].filter(Boolean).join(" · ");
}
let counter = 0;
function addSession({ name, provider, project, avatar, state = "libre", parentId = null }) {
  const id = "ses-" + (++counter);
  sessions.set(id, { id, name, provider, project, avatar, state, parentId,
    pendingTasks: state === "a_full" ? 3 : 0,
    messages: [{ who: "sistema", text: `Sesión creada (demo · ${provider}).` }] });
  return id;
}
let selectedId = null;
if (!SERVER) {
  selectedId = addSession({ name: "Ada", provider: "Qwen", project: "oficina-app", state: "a_full" });
  addSession({ name: "Lin", provider: "Qwen", project: "oficina-app", state: "cafe", parentId: selectedId });
  addSession({ name: "Grace", provider: "Codex", project: "docs", state: "descansando" });
}
let currentProject = "oficina-app";
let currentRel = "";
let serverProjects = [];
let fileRequest = 0;
let previewRequest = 0;
let hitTargets = [];
let tick = false;
const mapLabels = new Map();
const drafts = new Map();
const sending = new Set();
const animateOffice = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const roomMap = $("room-map");
const viewport = $("room-viewport");
let zoom = 1;
let aspect = 0;

function showError(message, id = "chat-error") {
  const target = $(id);
  target.hidden = !message;
  target.textContent = message;
}

function notify(message) {
  clearTimeout(noticeTimer);
  $("office-notice").textContent = message;
  $("office-notice").hidden = !message;
  if (message) noticeTimer = setTimeout(() => { $("office-notice").hidden = true; }, 3800);
}

function confirmAction(title, text, action) {
  const dialog = $("confirm-dialog");
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-ok").textContent = action;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
  });
}

function renderPower() {
  const transition = office.transition || powerRequest;
  const busy = !!transition;
  const { closed, qwenOnline } = office;
  const working = [...sessions.values()].some(agent => agent.provider === "Qwen" && agent.running);
  const powerLabels = { close: "Cerrando…", open: "Abriendo…" };
  $("layout").classList.toggle("office-closed", closed);
  $("demo-tag").textContent = closed ? "Cerrada" : connection;
  $("demo-tag").classList.toggle("live", !closed && connection === "En vivo");
  $("office-toggle").hidden = false;
  $("office-toggle").disabled = busy;
  $("office-toggle").textContent = powerLabels[transition] || (closed ? "Abrir oficina" : "Cerrar oficina");
  $("office-toggle").className = closed ? "primary" : "secondary";
  for (const id of ["team-toggle", "workspace-toggle", "new-agent"]) {
    $(id).hidden = closed;
    $(id).disabled = busy;
  }
  if (closed) {
    $("workspace").hidden = true;
    $("layout").classList.add("workspace-closed");
    $("workspace-toggle").setAttribute("aria-expanded", "false");
    for (const id of ["confirm-dialog", "team-dialog", "agent-dialog"]) {
      if ($(id).open) $(id).close("cancel");
    }
  }
  $("agent-roster").hidden = closed;
  $("chat").hidden = closed;
  $("model-controls").hidden = closed;
  $("qwen-status").classList.toggle("online", qwenOnline);
  const qwenIdle = qwenOnline ? "Qwen disponible" : "Qwen apagado";
  const qwenActive = qwenOnline ? "Qwen trabajando" : "Iniciando Qwen…";
  $("qwen-status").textContent = working ? qwenActive : qwenIdle;
  $("stop-qwen").disabled = busy || (!working && !qwenOnline);
  $("stop-qwen").textContent = transition === "stop-qwen" ? "Apagando…" : "Apagar Qwen";
}

async function power(action) {
  if (powerRequest || office.transition) return;
  if (action === "close" && !await confirmAction("¿Cerrar la oficina?",
    "Esto frena todos los turnos, apaga PolyStrata y ejecuta wsl --shutdown. Termina los procesos de todas tus distribuciones de WSL, incluidos Ubuntu y Docker. Guardá el trabajo abierto antes de cerrar.",
    "Cerrar oficina")) return;
  if (action === "stop-qwen" && !await confirmAction("¿Apagar Qwen?",
    "Se frenan los turnos de Qwen en curso y en cola, y se apaga PolyStrata. Podés volver a encenderlo escribiéndole a un agente de Qwen.",
    "Apagar Qwen")) return;
  showError("", "office-error");
  notify("");
  powerRequest = action;
  renderPower();
  try {
    applyAgents(await post("/api/office", { action }));
    if (action === "stop-qwen") notify("Qwen y PolyStrata apagados.");
    if (action === "close") notify("Oficina cerrada. PolyStrata y WSL apagados.");
  } catch (error) {
    showError(error.message, "office-error");
  } finally {
    powerRequest = "";
    renderPower();
  }
}
$("office-toggle").addEventListener("click", () => power(office.closed ? "open" : "close"));
$("stop-qwen").addEventListener("click", () => power("stop-qwen"));

const AVATARS = [
  ["beard", "Barba"], ["fade", "Degradado"], ["cap", "Gorra y barba"], ["curly", "Rulos y bigote"],
  ["braids", "Trenzas"], ["bob", "Melena"], ["bun", "Rodete"], ["punk", "Cresta"],
];
let editingId = null;
function previewAvatar(mode) {
  const preview = $(mode + "-preview");
  const avatar = $(mode + "-avatar").value;
  preview.hidden = !avatar;
  const id = mode === "profile" ? editingId : "preview";
  if (!id || !avatar) return;
  OfficeArt.portrait(preview, OfficeArt.appearances([{ id, avatar }]).get(id), false);
}
for (const mode of ["agent", "profile"]) {
  const select = $(mode + "-avatar");
  const options = mode === "agent" ? [["", "Aleatoria"], ...AVATARS] : AVATARS;
  for (const [value, label] of options) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  }
  select.addEventListener("change", () => previewAvatar(mode));
}
function editProfile(agent) {
  editingId = agent?.id || null;
  $("profile-form").hidden = !agent;
  showError("", "team-error");
  if (!agent) return;
  $("profile-title").textContent = "Editar a " + agent.name;
  $("profile-name").maxLength = agent.parentId ? 80 : 24;
  $("profile-name").value = agent.name;
  $("profile-avatar").value = agent.avatar;
  previewAvatar("profile");
  $("profile-name").focus();
}
$("profile-cancel").addEventListener("click", () => {
  editProfile(null);
  renderTeam();
});
$("profile-form").addEventListener("submit", async event => {
  event.preventDefault();
  const id = editingId;
  const name = $("profile-name").value.trim();
  const avatar = $("profile-avatar").value;
  const save = $("profile-save");
  if (!id || save.disabled) return;
  if (!name) return showError("Ingresá un nombre.", "team-error");
  showError("", "team-error");
  save.disabled = true;
  try {
    const result = await post("/api/agents/" + id + "/profile", { name, avatar });
    if (editingId === id) editProfile(null);
    applyAgents(result);
    renderTeam();
  } catch (error) {
    if (editingId === id) showError(error.message, "team-error");
  } finally { save.disabled = false; }
});

async function activate(agent) {
  if (!onFloor(agent)) {
    applyAgents(await post("/api/agents/" + agent.id + "/presence", { present: true }));
  }
  if ($("team-dialog").open) $("team-dialog").close();
  selectSession(agent.id);
  $("chat-input").focus({ preventScroll: true });
}

async function changeMember(agent, action) {
  showError("", "team-error");
  if (action === "activate") return activate(agent);
  if (action === "history") {
    $("team-dialog").close();
    selectSession(agent.id);
    return;
  }
  if (action === "edit") {
    editProfile(editingId === agent.id ? null : agent);
    renderTeam();
    return;
  }
  if (action === "hide") {
    applyAgents(await post("/api/agents/" + agent.id + "/presence", { present: false }));
    return;
  }
  const hasChildren = [...sessions.values()].some(row => row.parentId === agent.id);
  const scope = hasChildren ? "este agente, sus subagentes y sus chats locales" : "este agente y su chat local";
  if (await confirmAction("¿Borrar a " + agent.name + "?", "Se eliminarán de Mi Oficina " + scope +
    ". Esta acción es permanente. Los archivos del proyecto se conservan.", "Borrar")) {
    applyAgents(await post("/api/agents/" + agent.id + "/remove", {}));
  }
}

function renderTeam() {
  const list = $("team-list");
  if (editingId && !sessions.has(editingId)) editProfile(null);
  const focus = list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const agents = [...sessions.values()];
  list.replaceChildren();
  for (const agent of agents) {
    if (agent.coordinator) continue;
    const entry = document.createElement("div");
    entry.className = "member";
    const badge = document.createElement("canvas");
    badge.className = "agent-icon";
    badge.setAttribute("aria-hidden", "true");
    OfficeArt.portrait(badge, looks.get(agent.id), false);
    const label = document.createElement("div");
    const name = document.createElement("strong");
    const info = document.createElement("small");
    name.textContent = agent.name;
    const project = serverProjects.find(item => item.id === agent.project)?.label;
    const state = agent.running || agent.state === "fallido" || agent.state === "pausado" ? workStatus(agent) :
      agent.present ? "en la oficina" : "inactivo";
    info.textContent = [agent.provider, project, state].filter(Boolean).join(" · ");
    label.append(name, info);
    entry.append(badge, label);
    const task = [origin(agent), taskPreview(agent)].filter(Boolean).join(" · ");
    if (task) {
      const assignment = document.createElement("p");
      assignment.className = "member-task";
      assignment.textContent = task;
      assignment.title = task;
      entry.append(assignment);
    }
    const controls = document.createElement("div");
    controls.className = "member-actions";
    function button(text, action, disabled = false) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.dataset.key = agent.id + "-" + action;
      if (action === "edit") {
        b.setAttribute("aria-pressed", String(editingId === agent.id));
        b.setAttribute("aria-controls", "profile-form");
        if (disabled) b.title = "Podés editarlo cuando termine su tarea.";
      }
      b.className = action === "activate" && !onFloor(agent) ? "primary" : "secondary";
      b.disabled = disabled || !!office.transition;
      b.setAttribute("aria-label", text + " · " + agent.name);
      b.addEventListener("click", async () => {
        b.disabled = true;
        try { await changeMember(agent, action); }
        catch (error) { showError(error.message, "team-error"); }
        finally { b.disabled = false; }
      });
      controls.append(b);
    }
    button(onFloor(agent) ? "Chat" : "Activar", "activate");
    if (!onFloor(agent)) button("Historial", "history");
    if (agent.present) button("Ocultar", "hide", agent.running);
    button("Editar", "edit", agent.directTurn || agent.running);
    button("Borrar", "remove", agent.directTurn || agent.running);
    entry.append(controls);
    list.append(entry);
    if (focus) {
      const focused = [...controls.children].find(button => button.dataset.key === focus);
      focused?.focus({ preventScroll: true });
    }
  }
  if (!list.childElementCount) list.textContent = "Creá tu primer agente con Nuevo agente.";
}
$("team-toggle").addEventListener("click", () => {
  editProfile(null);
  renderTeam();
  $("team-dialog").showModal();
});
$("team-close").addEventListener("click", () => $("team-dialog").close());

// ---- Oficina pixel art ----
function drawOffice() {
  const team = [...sessions.values()].filter(onFloor);
  if (looks.size !== sessions.size) looks = OfficeArt.appearances([...sessions.values()]);
  hitTargets = OfficeArt.render(canvas, team, selectedId, tick, animateOffice, looks, office.closed);
  const ratio = canvas.width / canvas.height;
  if (ratio !== aspect) {
    aspect = ratio;
    viewport.style.setProperty("--room-ratio", aspect);
  }
  for (const [id, label] of mapLabels) {
    if (sessions.has(id) && onFloor(sessions.get(id))) continue;
    label.remove();
    mapLabels.delete(id);
  }
  for (const target of hitTargets) {
    let label = mapLabels.get(target.id);
    if (!label) {
      label = document.createElement("div");
      const task = document.createElement("small");
      task.className = "map-task";
      label.append(document.createElement("span"), task, document.createElement("small"));
      $("agent-labels").append(label);
      mapLabels.set(target.id, label);
    }
    const session = sessions.get(target.id);
    const owner = caller(session);
    const name = owner ? target.name.slice(0, 12) + " ← " + owner.name : target.name;
    const task = session.running ? taskPreview(session) : "";
    const detail = office.closed ? "" : session.running ? workStatus(session) : target.activity || "";
    if (label.firstElementChild.textContent !== name) label.firstElementChild.textContent = name;
    if (label.children[1].textContent !== task) label.children[1].textContent = task;
    label.children[1].hidden = !task;
    label.classList.toggle("delegated", !!owner);
    if (label.lastElementChild.textContent !== detail) label.lastElementChild.textContent = detail;
    label.lastElementChild.hidden = !detail;
    label.classList.toggle("failed", session.state === "fallido");
    label.style.left = (target.labelX / canvas.width * 100) + "%";
    label.style.top = (target.labelY / canvas.height * 100) + "%";
    label.classList.toggle("selected", target.id === selectedId);
  }
}
function zoomRoom(scale) {
  const old = roomMap.getBoundingClientRect();
  const frame = viewport.getBoundingClientRect();
  const anchorX = (frame.left + viewport.clientWidth / 2 - old.left) / old.width;
  const anchorY = (frame.top + viewport.clientHeight / 2 - old.top) / old.height;
  zoom = Math.min(2, Math.max(.75, scale));
  roomMap.style.setProperty("--room-zoom", zoom);
  viewport.classList.toggle("zoomed", zoom > 1);
  viewport.scrollLeft = roomMap.offsetWidth * anchorX - viewport.clientWidth / 2;
  viewport.scrollTop = roomMap.offsetHeight * anchorY - viewport.clientHeight / 2;
  $("zoom-reset").textContent = Math.round(zoom * 100) + " %";
  $("zoom-out").disabled = zoom === .75;
  $("zoom-in").disabled = zoom === 2;
}
$("zoom-out").addEventListener("click", () => zoomRoom(zoom - .25));
$("zoom-reset").addEventListener("click", () => zoomRoom(1));
$("zoom-in").addEventListener("click", () => zoomRoom(zoom + .25));
viewport.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const scale = { "+": zoom + .25, "=": zoom + .25, "-": zoom - .25, "0": 1 }[event.key];
  if (scale === undefined) return;
  event.preventDefault();
  zoomRoom(scale);
});
let pan = null;
let dragged = false;
canvas.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0) return;
  dragged = false;
  if (zoom <= 1) return;
  pan = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", event => {
  if (pan?.id !== event.pointerId) return;
  const dx = event.clientX - pan.x;
  const dy = event.clientY - pan.y;
  if (!dragged && Math.hypot(dx, dy) < 4) return;
  dragged = true;
  viewport.classList.add("panning");
  viewport.scrollLeft = pan.left - dx;
  viewport.scrollTop = pan.top - dy;
});
canvas.addEventListener("lostpointercapture", event => {
  if (pan?.id !== event.pointerId) return;
  pan = null;
  viewport.classList.remove("panning");
});
function selectSession(id) {
  if (!sessions.has(id)) return;
  if (office.closed) return;
  if (selectedId) drafts.set(selectedId, $("chat-input").value);
  selectedId = id;
  $("chat-input").value = drafts.get(id) || "";
  showError("");
  render();
}
function renderRoster() {
  const roster = $("agent-roster");
  const focused = roster.contains(document.activeElement) ? document.activeElement.dataset.session : null;
  roster.replaceChildren();
  $("office-count").textContent = office.closed ? "Luces apagadas" : hitTargets.length + (hitTargets.length === 1 ? " agente" : " agentes");
  for (const session of sessions.values()) {
    if (!onFloor(session)) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "agent-card";
    button.dataset.session = session.id;
    button.dataset.provider = session.provider.toLowerCase();
    button.setAttribute("aria-pressed", String(session.id === selectedId));
    const badge = document.createElement("canvas");
    badge.className = "agent-icon";
    badge.setAttribute("aria-hidden", "true");
    OfficeArt.portrait(badge, looks.get(session.id), session.coordinator);
    const label = document.createElement("span");
    label.className = "agent-label";
    const name = document.createElement("strong");
    name.textContent = session.name;
    const detail = document.createElement("small");
    const status = session.pendingTasks >= 3 ? session.pendingTasks + " pendientes" : workStatus(session);
    const role = session.coordinator ? "Orquestador" : origin(session) || session.provider;
    detail.textContent = [role, status].filter(Boolean).join(" · ");
    button.title = [session.name, role, status, taskPreview(session)].filter(Boolean).join("\n");
    label.append(name, detail);
    button.append(badge, label);
    button.addEventListener("click", () => selectSession(session.id));
    roster.append(button);
    if (session.id === focused) button.focus();
  }
}
canvas.addEventListener("click", (e) => {
  if (dragged || office.closed) return;
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * canvas.width / r.width,
        y = (e.clientY - r.top) * canvas.height / r.height;
  const target = hitTargets.findLast(item =>
    x >= item.x && x < item.x + item.width && y >= item.y && y < item.y + item.height);
  if (target) selectSession(target.id);
});
if (animateOffice) {
  setInterval(() => {
    if (document.hidden) return;
    tick = Math.floor(performance.now() / 440) % 2 === 0;
    drawOffice();
  }, 83);
}

// ---- Paneles ----
function renderWorkspace(selectedProject = sessions.get(selectedId)?.coordinator ? currentProject : sessions.get(selectedId)?.project) {
  const sel = $("project-select"), dsel = $("dialog-project");
  for (const box of [sel, dsel]) {
    box.replaceChildren();
    if (SERVER) {
      for (const p of serverProjects) {
        const opt = document.createElement("option");
        opt.value = p.id; opt.textContent = p.label; box.append(opt);
      }
    } else {
      for (const [id, p] of Object.entries(PROJECTS)) {
        const opt = document.createElement("option");
        opt.value = id; opt.textContent = p.label; box.append(opt);
      }
    }
  }
  const projects = SERVER ? serverProjects.map(project => project.id) : Object.keys(PROJECTS);
  const next = projects.includes(selectedProject) ? selectedProject : projects[0];
  sel.value = next ?? "";
  dsel.value = sel.value;
  if (currentProject !== next) {
    currentProject = next;
    currentRel = "";
    resetPreview();
  }
  if (currentProject && !$("workspace").hidden) fillFiles();
}
$("workspace-toggle").addEventListener("click", () => {
  const open = $("workspace").hidden;
  $("workspace").hidden = !open;
  $("layout").classList.toggle("workspace-closed", !open);
  $("workspace-toggle").setAttribute("aria-expanded", String(open));
  if (open && currentProject) fillFiles();
});
function resetPreview() {
  previewRequest += 1;
  $("preview-name").textContent = "Vista previa";
  $("file-preview").textContent = "Elegí un archivo.";
}
async function fillFiles() {
  const stamp = ++fileRequest;
  const list = $("file-list"); list.replaceChildren();
  if (currentRel) {
    const up = document.createElement("button"); up.type = "button"; up.textContent = "↑ Carpeta anterior";
    up.addEventListener("click", () => {
      const parts = currentRel.split("/").filter(Boolean); parts.pop();
      currentRel = parts.join("/"); resetPreview(); fillFiles();
    });
    list.append(up);
  }
  if (SERVER) {
    try {
      const j = await api("/api/browse?project=" + encodeURIComponent(currentProject) + "&rel=" + encodeURIComponent(currentRel));
      if (stamp !== fileRequest) return;
      for (const e of j.entries) {
        const b = document.createElement("button"); b.type = "button";
        b.textContent = e.name;
        b.className = e.dir ? "folder-entry" : "file-entry";
        b.addEventListener("click", () => {
          if (e.dir) { currentRel = currentRel ? currentRel + "/" + e.name : e.name; resetPreview(); fillFiles(); }
          else previewFile(e.name);
        });
        list.append(b);
      }
    } catch (err) {
      if (stamp !== fileRequest) return;
      const p = document.createElement("p"); p.textContent = err.message; list.append(p);
    }
    return;
  }
  const files = PROJECTS[currentProject]?.files || {};
  if (!Object.keys(files).length) {
    const p = document.createElement("p"); p.textContent = "Sin archivos."; list.append(p); return;
  }
  for (const [name, content] of Object.entries(files)) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = name; b.className = "file-entry";
    b.addEventListener("click", () => { $("preview-name").textContent = name; $("file-preview").textContent = content; });
    list.append(b);
  }
}
async function previewFile(name) {
  const stamp = ++previewRequest;
  const rel = currentRel ? currentRel + "/" + name : name;
  $("preview-name").textContent = name;
  try {
    const j = await api("/api/file?project=" + encodeURIComponent(currentProject) + "&rel=" + encodeURIComponent(rel));
    if (stamp !== previewRequest) return;
    let text;
    if (j.binary) text = "(archivo binario)";
    else if (j.truncated) text = "(archivo demasiado grande para previsualizar)";
    else text = j.text;
    $("file-preview").textContent = text;
  } catch (err) { if (stamp === previewRequest) $("file-preview").textContent = err.message; }
}
$("project-select").addEventListener("change", (e) => {
  currentProject = e.target.value; currentRel = ""; resetPreview();
  $("dialog-project").value = currentProject;
  fillFiles();
});
$("add-folder-btn").addEventListener("click", async () => {
  const inp = $("folder-path");
  if (!inp.value.trim()) return;
  try {
    const result = await post("/api/projects", { path: inp.value });
    serverProjects = result.projects;
    inp.value = ""; renderWorkspace(result.project);
  } catch (err) { $("file-preview").textContent = "Error: " + err.message; }
});
if (SERVER) $("add-folder").hidden = false;

function renderAssignment(session) {
  const task = $("chat-task");
  const owner = caller(session);
  if (task.dataset.session !== session?.id) task.open = false;
  task.dataset.session = session?.id || "";
  task.hidden = !origin(session) && !session?.assignment;
  if (!task.hidden) {
    $("task-owner").textContent = origin(session) || "Tarea";
    $("task-preview").textContent = taskPreview(session);
    $("task-text").textContent = session.assignment || "No se registró la consigna original.";
    $("task-parent").hidden = !owner;
    if (owner) $("task-parent").textContent = (onFloor(owner) ? "Ver chat de " : "Ver historial de ") + owner.name;
  }
  const row = $("chat-delegates");
  const workers = session ? [...sessions.values()].filter(agent => agent.running && caller(agent)?.id === session.id) : [];
  row.hidden = !workers.length;
  const signature = JSON.stringify(workers.map(agent => [agent.id, agent.name, workStatus(agent), taskPreview(agent)]));
  if (row.dataset.signature === signature) return;
  row.dataset.signature = signature;
  row.replaceChildren();
  for (const worker of workers) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = worker.name + " · " + workStatus(worker);
    button.title = [origin(worker), taskPreview(worker), workStatus(worker)].filter(Boolean).join("\n");
    button.addEventListener("click", () => selectSession(worker.id));
    row.append(button);
  }
}
$("task-parent").addEventListener("click", () => {
  const parent = caller(sessions.get(selectedId));
  if (parent) selectSession(parent.id);
});
$("history-activate").addEventListener("click", async () => {
  const agent = sessions.get(selectedId);
  if (!agent || onFloor(agent)) return;
  $("history-activate").disabled = true;
  try { await activate(agent); }
  catch (error) { showError(error.message); }
  finally { $("history-activate").disabled = false; }
});

function renderChat() {
  const ses = sessions.get(selectedId);
  const history = !!ses && !onFloor(ses);
  $("history-bar").hidden = !history;
  $("chat-form").hidden = history;
  renderAssignment(ses);
  const look = looks.get(selectedId);
  $("chat-portrait").hidden = !look;
  if (look) OfficeArt.portrait($("chat-portrait"), look, ses.coordinator);
  $("chat-title").textContent = ses?.name || "Chat";
  $("chat-title").title = $("chat-title").textContent;
  const model = $("chat-model");
  model.hidden = !ses?.model;
  model.textContent = [ses?.model, ses?.effort].filter(Boolean).join(" · ");
  model.title = model.textContent;
  $("chief-example").hidden = !ses?.coordinator;
  $("demo-state").value = ses?.state || "libre";
  $("demo-state").disabled = !ses;
  const parent = sessions.get(ses?.parentId);
  const workspace = serverProjects.find(project => project.id === ses?.project)?.label;
  $("chat-detail").textContent = ses
    ? [ses.running ? workStatus(ses) : history ? "Historial" : STATE_LABELS[ses.state],
        ses.coordinator ? "Orquestador" : ses.provider, !ses.coordinator && workspace,
        ses.pendingTasks > 0 && ses.pendingTasks + (ses.pendingTasks === 1 ? " pendiente" : " pendientes"),
        !ses.running && ses.lastFile].filter(Boolean).join(" · ")
    : "Creá un agente para chatear.";
  $("chat-input").placeholder = ses?.coordinator ? "Dale una tarea al jefe…" : "Escribí un mensaje…";
  $("chat-detail").title = $("chat-detail").textContent;
  $("chat-input").disabled = !ses || history || office.closed || office.transition === "close" ||
    (office.transition === "stop-qwen" && ses.provider === "Qwen");
  let waitingForParent = false;
  for (let ancestor = parent; ancestor; ancestor = sessions.get(ancestor.parentId)) {
    waitingForParent ||= ancestor.running;
  }
  $("send-message").disabled = $("chat-input").disabled || (SERVER && (ses.running || waitingForParent || sending.has(ses.id)));
  $("failed-review").hidden = !ses?.failure || ses.state !== "fallido";
  $("failure-description").textContent = ses?.failure || "";
  $("retry-review").hidden = history;
  $("retry-review").disabled = $("send-message").disabled;
  $("cancel-turn").hidden = !SERVER || !ses?.running;
  $("cancel-turn").textContent = ses?.directTurn ? "Frenar" : "Frenar turno padre";
  subBtn.disabled = !ses || !!ses.parentId;
  renderPermission(ses);
  const box = $("chat-messages");
  const priorScroll = box.scrollTop;
  const end = box.dataset.session !== (ses?.id || "") || box.scrollHeight - priorScroll - box.clientHeight < 40;
  box.dataset.session = ses?.id || "";
  box.replaceChildren();
  if (ses?.coordinator && !ses.messages.length) {
    const hint = document.createElement("p");
    hint.className = "chat-hint";
    hint.textContent = "Pedile una tarea y nombrá el proyecto o pegá la ruta de la carpeta entre comillas.";
    box.append(hint);
  }
  if (ses && !ses.coordinator && !ses.messages.length && (history || ses.running)) {
    const hint = document.createElement("p");
    hint.className = "chat-hint";
    hint.textContent = history ? "No hay mensajes guardados." : "Todavía no hay mensajes de este agente.";
    box.append(hint);
  }
  for (const m of ses?.messages || []) {
    const assigned = sessions.get(m.agentId);
    const div = document.createElement("div");
    div.className = "msg" + (m.who === "yo" ? " me" : m.who === "sistema" ? " system" : "");
    const b = document.createElement("b");
    b.textContent = m.who === "yo" ? "vos" : m.who === "sistema" ? "Oficina" :
      m.who === "jefe" ? "Jefe" : assigned?.name || m.who || ses?.name || "Oficina";
    const span = document.createElement("span");
    span.textContent = m.text;
    span.className = "msg-text";
    div.append(b, span);
    if (assigned && assigned.id !== ses.id) {
      const open = document.createElement("button");
      open.type = "button";
      open.className = "secondary msg-agent";
      open.textContent = (onFloor(assigned) ? "Ver chat de " : "Ver historial de ") + assigned.name;
      open.addEventListener("click", () => selectSession(assigned.id));
      div.append(open);
    }
    box.append(div);
  }
  box.scrollTop = end ? box.scrollHeight : priorScroll;
}
function renderPermission(session) {
  const panel = $("chat-permission");
  const approval = session?.approval;
  panel.hidden = !approval;
  if (panel.dataset.approval === (approval?.id || "")) return;
  panel.dataset.approval = approval?.id || "";
  panel.replaceChildren();
  if (!approval) return;
  const caption = document.createElement("strong");
  caption.textContent = "Permiso solicitado";
  const description = document.createElement("pre");
  description.textContent = approval.text;
  panel.append(caption, description);
  for (const option of approval.options) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = option.label;
    button.addEventListener("click", async () => {
      button.disabled = true;
      try { await post("/api/agents/" + session.id + "/permission", { id: approval.id, option: option.id }); }
      catch (error) { showError(error.message); button.disabled = false; }
    });
    panel.append(button);
  }
}
$("retry-review").addEventListener("click", async () => {
  const ses = sessions.get(selectedId);
  if (!ses?.failure || $("retry-review").disabled) return;
  sending.add(ses.id);
  showError("");
  renderChat();
  try {
    await post("/api/agents/" + ses.id + "/message", {
      text: "Retomá la tarea original de esta sesión con sus mismas restricciones. Entregá el resultado acá.",
    });
  } catch (error) { showError(error.message); }
  finally { sending.delete(ses.id); renderChat(); }
});
$("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const ses = sessions.get(selectedId), input = $("chat-input");
  if (!ses || !input.value.trim() || $("send-message").disabled) return;
  if (SERVER) {
    const text = input.value.trim();
    sending.add(ses.id); showError(""); renderChat();
    try {
      const result = await post("/api/agents/" + ses.id + "/message", { text, project: currentProject });
      if (result.projects) {
        serverProjects = result.projects;
        renderWorkspace(result.project);
      }
      drafts.delete(ses.id);
      if (selectedId === ses.id) input.value = "";
    } catch (error) { showError(error.message); }
    finally { sending.delete(ses.id); renderChat(); }
    return;
  }
  ses.messages.push({ who: "yo", text: input.value.trim() });
  ses.messages.push({ who: ses.name, text: "(demo) Recibí tu mensaje; el chat real llega en la etapa 3." });
  input.value = ""; renderChat();
});
$("cancel-turn").addEventListener("click", async () => {
  try { await post("/api/agents/" + selectedId + "/cancel", {}); }
  catch (error) { showError(error.message); }
});

// Botón extra para abrir subagentes sobre el personaje seleccionado
const subBtn = document.createElement("button");
subBtn.type = "button"; subBtn.textContent = "Abrir subagente"; subBtn.className = "secondary";
subBtn.addEventListener("click", () => {
  const parent = sessions.get(selectedId);
  if (!parent || parent.parentId) return;
  selectedId = addSession({ name: parent.name + " · ayudante",
    provider: parent.provider, project: parent.project, parentId: parent.id });
  render();
});
if (SERVER) $("demo-state").closest(".demo-state").hidden = true;
else $("demo-state").closest(".room-footer").append(subBtn);
$("demo-state").addEventListener("change", (event) => {
  const session = sessions.get(selectedId);
  if (session && STATE_LABELS[event.target.value]) {
    session.state = event.target.value;
    session.pendingTasks = session.state === "a_full" ? 3 : 0;
    drawOffice(); renderChat(); renderRoster();
  }
});

$("new-agent").addEventListener("click", () => {
  showError("", "agent-form-error");
  previewAvatar("agent");
  $("agent-dialog").showModal();
});
$("cancel-dialog").addEventListener("click", () => $("agent-dialog").close());
$("agent-form").addEventListener("submit", async (event) => {
  const f = new FormData($("agent-form"));
  const name = f.get("name")?.trim() || "";
  const avatar = f.get("avatar") || "";
  if (SERVER) {
    event.preventDefault();
    const dialog = $("agent-dialog");
    const submit = dialog.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const { id } = await post("/api/agents", { name, avatar, provider: f.get("provider"), project: f.get("project") });
      applyAgents(await api("/api/agents"));
      selectSession(id);
      $("agent-form").reset();
      dialog.close();
      $("chat-input").focus();
    } catch (error) { showError(error.message, "agent-form-error"); }
    finally { submit.disabled = false; }
    return;
  }
  selectedId = addSession({ name: name || f.get("provider") + " " + (sessions.size + 1), avatar,
    provider: f.get("provider"), project: f.get("project") });
  render();
});

function render() { renderWorkspace(); drawOffice(); renderChat(); renderRoster(); }

function applyAgents({ agents, office: state }) {
  const previous = sessions.get(selectedId);
  office = state;
  sessions.clear();
  for (const agent of agents) sessions.set(agent.id, agent);
  // Streamed tokens should not replace buttons while someone is selecting an agent.
  const signature = JSON.stringify([state.closed, state.transition, agents.map(agent => [
    agent.id, agent.name, agent.avatar, agent.project, agent.parentId, agent.state, agent.present,
    agent.assignedBy, taskPreview(agent), agent.activity, agent.file,
    agent.running, agent.directTurn, agent.pendingTasks, agent.coordinator,
  ])]);
  const teamChanged = signature !== teamSignature;
  if (teamChanged) {
    teamSignature = signature;
    looks = OfficeArt.appearances(agents);
  }
  for (const id of drafts.keys()) if (!sessions.has(id)) drafts.delete(id);
  const selected = sessions.get(selectedId);
  // Un agente temporal puede salir del mapa mientras se está leyendo su respuesta.
  // Solo cambiamos de chat al ocultar manualmente al agente, borrarlo o cerrar.
  if (!selected || (!onFloor(selected) && (previous?.present || office.closed))) {
    if (sessions.has(selectedId)) drafts.set(selectedId, $("chat-input").value);
    selectedId = agents.find(agent => agent.coordinator)?.id || agents[0]?.id || null;
    $("chat-input").value = drafts.get(selectedId) || "";
    if (!office.closed && !office.transition) renderWorkspace();
  }
  renderPower();
  drawOffice();
  renderChat();
  if (teamChanged) {
    renderRoster();
    if ($("team-dialog").open) renderTeam();
  }
}

if (SERVER) {
  $("demo-tag").textContent = "Conectando";
  Promise.all([api("/api/projects"), api("/api/agents")]).then(([{ projects }, snapshot]) => {
    serverProjects = projects;
    selectedId = snapshot.agents.find(agent => agent.coordinator)?.id || null;
    applyAgents(snapshot);
    renderWorkspace();
    const events = new EventSource("/api/agents/events");
    events.addEventListener("open", () => {
      connection = "En vivo";
      renderPower();
    });
    events.addEventListener("error", () => {
      connection = "Reconectando";
      renderPower();
    });
    events.addEventListener("message", (event) => applyAgents(JSON.parse(event.data)));
  }).catch((error) => {
    render();
    $("demo-tag").textContent = "Sin conexión";
    showError(error.message, "office-error");
  });
} else render();
