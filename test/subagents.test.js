"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { OfficeAgents, COORDINATOR_ID } = require("../office-agents");

function setup(provider, store) {
  const project = { id: "example", label: "Ejemplo", path: "C:\\example" };
  const opts = { root: __dirname, getProject: () => project, listProjects: () => [project], store };
  const app = new OfficeAgents(opts);
  app.ensureCoordinator(project.id);
  const { id } = app.create({ name: "Padre", provider, project: project.id });
  const agent = app.agents.get(id);
  agent.engineId = "ses_parent";
  const task = { agent, project, capture: true, children: new Map(), chunks: new Map(), tools: new Map(),
    qwenBusy: new Set(), missingChildren: new Map(), qwenStarted: 1000, abort: new AbortController() };
  return { app, task, agent, opts };
}

test("Codex anuncia subAgentActivity en el hilo padre sin thread/started y el resultado queda guardado una vez", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "office-subagent-"));
  const store = path.join(dir, "roster.json");
  t.after(() => { fs.unlinkSync(store); fs.rmdirSync(dir); });
  const { app, task, agent, opts } = setup("Codex", store);
  const item = { type: "subAgentActivity", agentThreadId: "child", kind: "started",
    agentPath: "/root/revisar_interfaz", model: "sample", reasoningEffort: "high" };
  for (const method of ["item/started", "item/completed"]) app.codexEvent(task, method, { threadId: agent.engineId, item });
  const child = task.children.get("child");
  assert.equal(child.running, true);
  assert.equal(child.parentId, agent.id);
  assert.equal(child.assignment, "revisar interfaz");
  assert.ok(child.avatar && child.name !== child.assignment);
  assert.equal(child.messages.length, 1);
  app.codexEvent(task, "item/completed", { threadId: "child", item: { type: "agentMessage", id: "reply", text: "¡Listo!" } });
  app.codexEvent(task, "turn/completed", { threadId: "child", turn: { status: "completed" } });
  app.codexEvent(task, "item/completed", { threadId: agent.engineId, item: { ...item, kind: "completed" } });
  const reloaded = new OfficeAgents(opts);
  const row = reloaded.agents.get(child.id);
  assert.equal(row.running || row.present, false);
  assert.equal(row.name, child.name);
  assert.equal(row.messages.at(-1).text, "¡Listo!");
  const reports = reloaded.agents.get(agent.id).messages.filter(m => m.report);
  assert.deepEqual(reports, [{ who: child.name, text: "¡Listo!", report: true, agentId: child.id }]);
});

test("el resultado del nieto llega a su padre inmediato y una interrupción no se presenta como éxito", () => {
  const { app, task, agent } = setup("Codex");
  function notify(threadId, child, kind) {
    app.codexEvent(task, "item/started", { threadId, item: {
      type: "subAgentActivity", kind, agentThreadId: child, agentPath: "/root/" + child,
    } });
  }
  notify(agent.engineId, "child", "started");
  notify("child", "grandchild", "started");
  const child = task.children.get("child");
  const nested = task.children.get("grandchild");
  app.codexEvent(task, "item/completed", {threadId: "grandchild", item: {type: "agentMessage", id: "nested", text: "42"}});
  app.codexEvent(task, "turn/completed", {threadId: "grandchild", turn: {status:"completed"}});
  assert.equal(nested.parentId, child.id);
  assert.equal(child.messages.at(-1).text, "42");
  assert.equal(agent.messages.length, 0);
  notify(agent.engineId, "child", "interrupted");
  assert.equal(child.running, false);
  assert.equal(child.state, "pausado");
  assert.equal(agent.messages.filter(m => m.report).length, 0);
});

test("OpenCode combina el stream ACP y la consulta de sesiones sin duplicar al agente ni el informe", async () => {
  const { app, task, agent } = setup("Qwen");
  const child = { id: "ses_x", parentID: agent.engineId, title: "Revisar una función", time: { busy: 1050, idle: 900 } };
  app.openCodeRecords = async () => [child];
  const notify = update => app.acpEvent(task, "session/update", {
    sessionId: agent.engineId, _meta: { "opencode/child-session": child }, update,
  });
  notify({sessionUpdate:"subagent_update", status:"running"});
  await app.syncQwenChildren(agent, task);
  const row = task.children.get(child.id);
  assert.ok(row.running);
  assert.equal(row.assignment, child.title);
  for (const text of ["Revisión ", "OK"]) notify({ sessionUpdate:"agent_message_chunk", content:{type:"text", text} });
  notify({sessionUpdate:"subagent_update", status:"completed"});
  child.time.idle = 1200;
  await app.syncQwenChildren(agent, task);
  assert.equal(task.qwenBusy.size, 0);
  assert.equal(task.children.size, 1);
  assert.equal(row.present || row.running, false);
  assert.deepEqual(agent.messages.map(m => m.text), ["Revisión OK"]);
});

test("un resultado tardío de OpenCode se recupera por API sin copiar razonamiento ni sesiones previas", async () => {
  const { app, task, agent } = setup("Qwen");
  app.openCodeRecords = async (_, route) => route === "/api/session" ? [
    { id: "ses_old", parentID: agent.engineId, title: "Pasada", time: { busy: 60, idle: 80 } },
    { id: "ses_ok", parentID: agent.engineId, title: "Actual", time: { busy: 1001, idle: 1100 } },
  ] : [{ role: "assistant", parts: [{ type:"reasoning", text:"interno" }, { type:"text", text:"Resultado" }] }];
  await app.syncQwenChildren(agent, task);
  await app.syncQwenChildren(agent, task);
  assert.deepEqual(agent.messages.map(m => m.text), ["Resultado"]);
  assert.equal(task.children.size, 1);
  assert.ok(!app.agents.get(COORDINATOR_ID).running);
});
