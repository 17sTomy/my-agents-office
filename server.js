"use strict";
// Oficina de Agentes — workspace y agentes locales.
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { OfficeAgents, COORDINATOR_ID } = require("./office-agents");

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const DATA_FILE = path.join(ROOT, "projects.json");
const PORT = Number(process.env.PORT || 8741);
const MAX_PREVIEW = 512 * 1024;

// Solo carpetas agregadas explícitamente, dentro de unidades/UNC ya resueltas.
let projects = [];
let projectWrites = Promise.resolve();
const agents = new OfficeAgents({
  root: ROOT,
  getProject: (id) => projects.find((project) => project.id === id),
  listProjects: () => projects,
  store: process.env.OFFICE_CHAT_STORE || path.join(process.env.LOCALAPPDATA, "MiOficina", "agents.json"),
});
async function loadProjects() {
  try { projects = JSON.parse(await fs.readFile(DATA_FILE, "utf8")); }
  catch { projects = []; }
  if (!projects.length) {
    // Proyecto inicial "Mi oficina": la propia carpeta del proyecto.
    const real = await fs.realpath(ROOT);
    projects = [{ id: "proj-oficina", path: real, label: "Mi oficina" }];
    await saveProjects();
  }
}
async function saveProjects() {
  const content = JSON.stringify(projects, null, 2);
  const write = projectWrites.catch(() => {}).then(async () => {
    const scratch = DATA_FILE + ".tmp";
    await fs.writeFile(scratch, content);
    await fs.rename(scratch, DATA_FILE);
  });
  projectWrites = write;
  await write;
}

async function addProject(directory) {
  let real;
  try { real = await fs.realpath(path.resolve(directory)); }
  catch { throw httpError(400, "La carpeta no existe: " + directory); }
  if (!(await fs.stat(real)).isDirectory()) throw httpError(400, "No es una carpeta.");
  const prior = projects.find((project) => project.path === real);
  if (prior) return prior;
  const project = { id: "proj-" + randomUUID(), path: real, label: path.basename(real) || real };
  projects.push(project);
  await saveProjects();
  return project;
}

function mentionedFolder(text) {
  if (typeof text !== "string") return "";
  const phrase = /\b(?:en|carpeta|proyecto|workspace|ruta)\s+(?:"([^"\r\n]+)"|“([^”\r\n]+)”|((?:[A-Za-z]:[\\/]|\/home\/|\\\\wsl(?:\.localhost|\$)\\)\S+))/giu;
  for (const [, quoted, smartQuotes, bare] of text.matchAll(phrase)) {
    const candidate = quoted || smartQuotes || bare;
    if (/^\/home\/[^/]+/.test(candidate)) return "\\\\wsl.localhost\\Ubuntu-24.04" + candidate.replaceAll("/", "\\");
    if (/^(?:[A-Za-z]:[\\/]|\\\\wsl(?:\.localhost|\$)\\Ubuntu-24\.04\\)/i.test(candidate)) return candidate;
  }
  return "";
}

// Resolve real path and enforces containment (follows symlinks/junctions to the real target).
async function resolveInside(dir) {
  const real = await fs.realpath(dir);
  return real;
}
async function resolveInsideProject(projectId, rel) {
  const project = projects.find(p => p.id === projectId);
  if (!project) throw httpError(404, "Proyecto no encontrado");
  const base = await fs.realpath(project.path);
  const target = await fs.realpath(path.resolve(base, rel));
  if (target !== base && !target.startsWith(base + path.sep))
    throw httpError(403, "Ruta fuera del proyecto");
  return target;
}
function httpError(code, message) {
  const e = new Error(message); e.code = code; return e;
}

function checkOrigin(req) {
  // Solo mutaciones: mismo origen (app servida por este servidor) o file://.
  const origin = req.headers.origin;
  if (!origin) return true; // file:// y peticiones sin Origin
  const host = origin.replace(/^https?:\/\//, "");
  return host === `127.0.0.1:${PORT}` || host === `localhost:${PORT}`;
}

async function readBody(req, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw httpError(413, "Demasiado grande");
    chunks.push(c);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw httpError(400, "Se esperaba un objeto JSON.");
}

async function listDir(abs) {
  const entries = await fs.readdir(abs, { withFileTypes: true });
  return entries.map(e => ({ name: e.name, dir: e.isDirectory() })).sort((a, b) =>
    (a.dir === b.dir) ? a.name.localeCompare(b.name) : a.dir ? -1 : 1);
}

async function readTextFile(abs) {
  const st = await fs.stat(abs);
  if (!st.isFile()) throw httpError(400, "No es un archivo");
  if (st.size > MAX_PREVIEW) return { truncated: true, text: null, size: st.size };
  const buf = await fs.readFile(abs);
  const text = buf.toString("utf8");
  if (text.includes("\u0000")) return { binary: true, text: null, size: st.size };
  return { truncated: false, binary: false, text, size: st.size };
}

async function api(req, res, url) {
  if (url.pathname === "/api/health" && req.method === "GET") {
    return { ok: true, service: "my-agents-office" };
  }
  if (url.pathname === "/api/agents" && req.method === "GET") {
    return { ok: true, ...agents.data() };
  }
  if (url.pathname === "/api/office" && req.method === "POST") {
    const { action } = await readBody(req);
    await agents.power(action);
    return { ok: true, ...agents.data() };
  }
  if (agents.transition === "close" || agents.closed) {
    if (url.pathname !== "/api/projects" || req.method !== "GET") throw httpError(409, "Abrí la oficina para continuar.");
  }
  if (url.pathname === "/api/agents" && req.method === "POST") {
    return { ok: true, ...agents.create(await readBody(req)) };
  }
  const action = /^\/api\/agents\/([\w-]+)\/(message|cancel|permission|presence|profile|remove)$/.exec(url.pathname);
  if (action && req.method === "POST") {
    const [, id, verb] = action;
    const body = await readBody(req);
    if (verb === "profile" || verb === "presence" || verb === "remove") {
      if (verb === "presence") agents.setPresence(id, body.present);
      else if (verb === "profile") agents.profile(id, body);
      else agents.remove(id);
      return { ok: true, ...agents.data() };
    }
    if (verb === "message") {
      const folder = id === COORDINATOR_ID && !agents.active.has(id) ? mentionedFolder(body.text) : "";
      const project = folder ? await addProject(folder) : null;
      agents.send(id, body.text, { defaultProject: project?.id || body.project });
      return { ok: true, projects: project ? projects : undefined, project: project?.id };
    }
    if (verb === "cancel") agents.cancel(id);
    if (verb === "permission") agents.decide(id, body.id, body.option);
    return { ok: true };
  }
  if (url.pathname === "/api/projects" && req.method === "GET") {
    return { ok: true, projects };
  }
  if (url.pathname === "/api/projects" && req.method === "POST") {
    if (!checkOrigin(req)) throw httpError(403, "Origen no permitido");
    const body = await readBody(req);
    const p = typeof body.path === "string" ? body.path.trim() : "";
    if (!p) throw httpError(400, "Falta la ruta");
    const project = await addProject(p);
    return { ok: true, projects, project: project.id };
  }
  if (url.pathname === "/api/projects" && req.method === "DELETE") {
    if (!checkOrigin(req)) throw httpError(403, "Origen no permitido");
    const id = url.searchParams.get("id");
    projects = projects.filter(x => x.id !== id);
    await saveProjects();
    return { ok: true, projects };
  }
  if (url.pathname === "/api/browse" && req.method === "GET") {
    const projectId = url.searchParams.get("project");
    const rel = url.searchParams.get("rel") || "";
    const abs = await resolveInsideProject(projectId, rel);
    const entries = await listDir(abs);
    return { ok: true, rel, entries };
  }
  if (url.pathname === "/api/file" && req.method === "GET") {
    const projectId = url.searchParams.get("project");
    const rel = url.searchParams.get("rel");
    if (!rel) throw httpError(400, "Falta la ruta");
    const abs = await resolveInsideProject(projectId, rel);
    const file = await readTextFile(abs);
    return { ok: true, ...file };
  }
  throw httpError(404, "Ruta desconocida");
}

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  // Host check: solo loopback.
  if (req.headers.host !== `127.0.0.1:${PORT}` && req.headers.host !== `localhost:${PORT}`) {
    return sendJSON(res, 403, { ok: false, error: "Host no permitido" });
  }
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname.startsWith("/api/")) {
      if (req.method !== "GET" && (!checkOrigin(req) || !req.headers["content-type"]?.startsWith("application/json"))) {
        return sendJSON(res, 403, { ok: false, error: "La solicitud debe venir de la oficina local." });
      }
      if (url.pathname === "/api/agents/events" && req.method === "GET") return agents.stream(res);
      const data = await api(req, res, url);
      return sendJSON(res, 200, data);
    }
    // Static from public/ only, contained.
    let rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    const abs = await fs.realpath(path.resolve(PUBLIC, rel));
    if (abs !== PUBLIC && !abs.startsWith(PUBLIC + path.sep))
      return sendJSON(res, 403, { ok: false, error: "Fuera de public" });
    const data = await fs.readFile(abs);
    const types = {
      ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8", ".webmanifest": "application/manifest+json",
      ".ico": "image/x-icon", ".png": "image/png",
    };
    res.writeHead(200, {
      "Content-Type": types[path.extname(abs)] || "application/octet-stream",
      "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff",
    });
    res.end(data);
  } catch (err) {
    // fs usa códigos string (ENOENT, etc.): mapear a HTTP.
    const known = { ENOENT: 404, EACCES: 403, EPERM: 403 };
    const code = typeof err.code === "number" ? err.code : (known[err.code] || 500);
    sendJSON(res, code, { ok: false, error: err.message });
  }
});

loadProjects().then(() => {
  agents.ensureCoordinator(projects.find(project => project.id === "proj-oficina")?.id || projects[0].id);
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`Oficina de Agentes en http://127.0.0.1:${PORT}/`);
    console.log(`Modo demo: abrir public/index.html directamente desde disco.`);
    // The saved roster is enough until a Qwen request actually needs Ubuntu.
    void agents.checkQwen();
    setInterval(() => { if (agents.listeners.size) void agents.checkQwen(); }, 6000).unref();
  });
});
