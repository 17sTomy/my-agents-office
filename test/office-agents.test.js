"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { OfficeAgents, COORDINATOR_ID } = require("../office-agents");

function fixture() {
  const project = { id: "sample", path: "C:\\sample", label: "Demo" };
  const app = new OfficeAgents({
    root: __dirname, getProject: id => id === project.id ? project : undefined,
    listProjects: () => [project],
  });
  app.ensureCoordinator(project.id);
  return { app, project, chief: app.agents.get(COORDINATOR_ID) };
}

test("personajes variados, editables y desvinculados de la cantidad de escritorios", () => {
  const { app, project, chief } = fixture();
  const ids = Array.from({ length: 16 }, () => app.create({ provider: "Codex", project: project.id }).id);
  assert.equal(new Set(ids.map(id => app.agents.get(id).name)).size, 16);
  for (const batch of [ids.slice(0, 8), ids.slice(8)]) {
    assert.equal(new Set(batch.map(id => app.agents.get(id).avatar)).size, 8);
  }
  const agent = app.agents.get(ids[0]);
  const history = agent.messages;
  app.setPresence(agent.id, false);
  app.profile(agent.id, { name: "Leo", avatar: "fade" });
  assert.equal(agent.name, "Leo");
  assert.equal(agent.avatar, "fade");
  assert.equal(agent.present, false);
  assert.equal(agent.messages, history);
  assert.throws(() => app.profile(chief.id, { name: "Otro", avatar: "cap" }));
  assert.throws(() => app.profile(agent.id, { name: "Otro", avatar: "missing" }));
  app.remove(agent.id);
  assert(!app.agents.has(agent.id));
});

test("el Jefe pide la revisión después de Qwen en el mismo proyecto", () => {
  const { app, chief, project } = fixture();
  const calls = [];
  app.send = (id, text, options) => calls.push({ id, text, options });
  const output = { reply: "Arreglo mínimo.", assignments: [{
    provider: "Qwen", name: "Leo", worker: "", project: project.id, task: "Corregir saludo", review: true,
  }] };
  app.dispatch({ agent: chief, chunks: new Map([[0, { text: JSON.stringify(output) }]]) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.review, true);
  const agent = app.agents.get(calls[0].id);
  const task = { agent, project, text: calls[0].text, children: new Map(), messageStart: 1 };
  agent.messages.push({ who: "Leo", text: "Resultado de una tarea pasada" });
  app.startReview(task, chief);
  assert.equal(calls.length, 1);
  agent.messages.push({ who: "Leo", text: "Cambio en saludo.js" });
  app.startReview(task, chief);
  assert.equal(calls.length, 2);
  const reviewer = app.agents.get(calls[1].id);
  assert.equal(reviewer.provider, "Codex");
  assert.equal(reviewer.project, agent.project);
  assert.equal(calls[1].options.reviewing, true);
  assert.match(calls[1].text, /saludo.js/);
  assert.doesNotMatch(calls[1].text, /tarea pasada/);
});

test("la revisión de Codex usa el sandbox de lectura y publica el modelo reportado", async () => {
  const { app, project } = fixture();
  const { id } = app.create({ project: project.id, provider: "Codex" });
  const agent = app.agents.get(id);
  const task = { agent, project, text: "Revisar", reviewing: true, abort: new AbortController() };
  const calls = new Map();
  task.rpc = {
    send() {},
    async call(method, params) {
      calls.set(method, params);
      if (method === "model/list") return { data: [{ model: "example", isDefault: true }] };
      if (method === "thread/start") return { thread: { id: "example" }, model: "example", reasoningEffort: "high" };
      if (method === "turn/start") {
        task.finish();
        return { turn: { id: "test" } };
      }
    },
  };
  await app.runCodex(task);
  assert.equal(calls.get("thread/start").sandbox, "read-only");
  assert.equal(calls.get("turn/start").sandboxPolicy.type, "readOnly");
  assert.deepEqual([agent.model, agent.effort], ["example", "high"]);
});

test("Qwen atiende un pedido por vez y permite cancelar el siguiente sin lanzarlo", async () => {
  const { app, project } = fixture();
  const create = () => app.create({ project: project.id, provider: "Qwen" }).id;
  const first = create(), second = create();
  const seen = [];
  let release;
  app.run = async task => {
    seen.push(task.agent.id);
    await new Promise(resolve => { release = resolve; });
  };
  app.send(first, "Uno");
  app.send(second, "Dos");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(seen, [first]);
  app.cancel(second);
  release();
  await app.qwenLane;
  assert.deepEqual(seen, [first]);
  assert.equal(app.agents.get(second).running, false);
});
