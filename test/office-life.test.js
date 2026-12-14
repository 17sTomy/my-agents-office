"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { runInNewContext } = require("node:vm");

// Each test gets a fresh copy of the same stateful script loaded by the browser.
const source = readFileSync(path.join(__dirname, "../public/office-life.js"), "utf8");
function createOffice() {
  return runInNewContext(source + "\nOfficeLife;", {}, { filename: "office-life.js" });
}

function chief(state = "descansando") {
  return { id: "chief", coordinator: true, state };
}

test("el jefe recorre las actividades sin atravesar la mesa de billar ni la pista de bowling", () => {
  const office = createOffice();
  const sessions = [chief()];
  const actions = new Set();
  let previous;
  for (let time = 0; time <= 130_000; time += 100) {
    const { residents, seats } = office.update(sessions, time, true, false);
    const { action, place } = residents[0];
    const { u, v } = place;
    actions.add(action);
    assert.equal(seats.size, 0);
    assert.ok(u >= 0 && u <= 16 && v >= 0 && v <= 16, "salió de la oficina");
    assert.ok(!(u > .35 && u < 2.15 && v > 10 && v < 14.85), "pisó la pista de bowling");
    assert.ok(!(u > 3.44 && u < 6.62 && v > 13.25 && v < 15.04), "atravesó el billar");
    if (previous) {
      const distance = Math.hypot(u - previous.u, v - previous.v);
      assert.ok(distance < .5, "saltó entre habitaciones");
      if (action === "walk") assert.ok(distance > 0, "caminó sin avanzar");
    }
    previous = { u, v };
  }
  for (const action of ["walk", "coffee", "beer", "sleep", "console", "tv", "pinball", "pool",
    "bowling", "slots", "roulette", "blackjack"]) {
    assert.ok(actions.has(action), "faltó la actividad " + action);
  }
});

test("una tarea interrumpe el paseo, lleva al agente al escritorio y libera el puesto al terminar", () => {
  const office = createOffice();
  const agent = chief();
  const step = time => office.update([agent], time, true, false);
  step(0);
  assert.equal(step(5500).residents[0].action, "walk");
  agent.state = "leyendo";
  const started = step(5600);
  const desk = office.desks[0];
  assert.equal(started.seats.get(desk), agent);
  assert.equal(started.residents[0].action, "walk");
  assert.equal(started.residents[0].place.goal, desk.seat);
  for (let time = 5700; time < 16_000; time += 100) step(time);
  agent.state = "editando";
  const { action, place } = step(16_000).residents[0];
  assert.equal(action, "work");
  assert.equal(place.u, desk.seat.u);
  assert.equal(place.v, desk.seat.v);
  agent.state = "descansando";
  const ended = step(16_100);
  assert.equal(ended.seats.size, 0);
  assert.equal(ended.residents[0].action, "walk");
  assert.notEqual(ended.residents[0].place.goal.action, "work");
});

test("nueve agentes trabajan en puestos distintos y al retirarse desaparecen del plano", () => {
  const office = createOffice();
  const agents = Array.from({ length: 9 }, (_, index) => ({ id: String(index), state: "ejecutando" }));
  const { seats, residents } = office.update(agents, 0, true, false);
  assert.equal(seats.size, agents.length);
  assert.equal(new Set(seats.values()).size, agents.length);
  assert.equal(new Set(residents.map(({ place }) => place.u + "," + place.v)).size, agents.length);
  const empty = office.update([], 100, true, false);
  assert.equal(empty.residents.length, 0);
  assert.equal(empty.seats.size, 0);
  agents[0].state = "cola";
  const returned = office.update([agents[0]], 200, true, false);
  assert.equal(returned.residents[0].action, "coffee");
  assert.equal(returned.seats.size, 0);
});

test("con movimiento reducido se respetan las tareas y las esperas sin animaciones automáticas", () => {
  const office = createOffice();
  const agent = chief();
  const step = time => office.update([agent], time, false, false).residents[0];
  const first = step(0).action;
  assert.equal(step(90_000).action, first);
  agent.state = "esperando";
  assert.equal(step(90_100).action, "coffee");
  agent.state = "ejecutando";
  assert.equal(step(90_200).action, "work");
});

test("al cerrar, el jefe deja la PC y se queda en la consola hasta la reapertura", () => {
  const office = createOffice();
  const agent = chief("ejecutando");
  const worker = { id: "dev", state: "editando" };
  assert.equal(office.update([agent, worker], 0, true, false).seats.size, 2);
  // The UI passes only the chief to the floor while the office is closed.
  for (const time of [100, 20_000, 120_000]) {
    const { residents, seats } = office.update([agent], time, true, true);
    assert.equal(seats.size, 0);
    assert.equal(residents[0].action, "console");
    assert.equal(residents[0].place.goal.seat, true);
  }
  const reopened = office.update([agent], 120_100, true, false);
  assert.equal(reopened.seats.size, 1);
  assert.equal(reopened.residents[0].action, "work");
});
