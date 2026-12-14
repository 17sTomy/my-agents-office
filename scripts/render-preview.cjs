"use strict";

// Optional README preview. No server, agent credentials or user data are needed.
// Node 22.12+ with @napi-rs/canvas@0.1.100 and sharp@0.35.5 on NODE_PATH.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const { createCanvas } = require("@napi-rs/canvas");
const sharp = require("sharp");

const root = path.resolve(__dirname, "..");
const frameMs = 100;
const duration = 13800; // Three complete bowling rounds.
const frames = duration / frameMs;
const view = createCanvas(920, 566);
const scene = createCanvas(1, 1);
const ctx = view.getContext("2d");
let time = 0;

const context = vm.createContext({
  performance: { now: () => 800 + time },
  document: { createElement: () => createCanvas(1, 1) },
});
for (const file of ["office-life.js", "game-room.js", "gaming-desks.js", "office-art.js"]) {
  const source = fs.readFileSync(path.join(root, "public", file), "utf8");
  vm.runInContext(source, context, { filename: file });
}
const { OfficeArt, OfficeLife } = vm.runInContext("({ OfficeArt, OfficeLife })", context);

// Schedule just the departures. OfficeLife still chooses the paths and moves the
// actors, and OfficeArt draws all the sprites, props and synchronized games.
const cast = [
  ["Ada", "bun", "work"],
  ["Leo", "beard", "work"],
  ["Uma", "braids", "work"],
  ["Ian", "curly", "work"],
  ["Luz", "bob", "work"],
  ["Max", "punk", "work", 1100, "pinball", 8600],
  ["Jefe", null, "console", 2700, "beer", 9200],
  ["Ivo", "cap", "bowling"],
  ["Mia", "braids", "pool", 4200, "slots", 10300],
  ["Teo", "fade", "blackjack", 500, "roulette", 7600],
  ["Noa", "bun", "sleep"],
  ["Eva", "bob", "coffee"],
];
const team = cast.map(([name, avatar]) => ({
  name, id: name, avatar, coordinator: name === "Jefe", state: "editando",
}));
const looks = OfficeArt.appearances(team);
const { residents } = OfficeLife.update(team, context.performance.now(), false, false);
// Keep this order aligned with visits in office-life.js. No map coordinates are duplicated.
const visits = [
  "console", "coffee", "pinball", "beer", "pool", "blackjack",
  "sleep", "bowling", "slots", "tv", "roulette",
];

function schedule() {
  for (const { session, place, index } of residents) {
    const [, , start, leave, visit, back] = cast[index];
    place.until = Infinity;
    const next = time === leave ? visit : time === 0 || time === back ? start : null;
    if (!next) continue;
    session.state = next === "work" ? "editando" : "descanso";
    if (next !== "work") {
      place.next = visits.indexOf(next);
      place.until = 0;
    }
  }
  team[0].pendingTasks = time < 4600 || time >= 10800 ? 4 : 0;
}
schedule();
OfficeLife.update(team, context.performance.now(), false, false);

const haze = ctx.createRadialGradient(396, 169, 50, 400, 202, 540);
haze.addColorStop(0, "#49305c");
haze.addColorStop(.61, "#271c38");
haze.addColorStop(1, "#121020");

function stars() {
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, view.width, view.height);
  const turn = time * 2 * Math.PI / duration;
  for (let i = 1; i < 234; i++) {
    const phase = turn * (1 + i % 3) + i * 3.51;
    const x = Math.round(i * 315.43 % view.width + 4 * Math.sin(turn + i));
    const y = Math.round(i * 175.91 % view.height + 3 * Math.cos(turn + i));
    ctx.fillStyle = ["#ffdbb5", "#d1bcff", "#9edecb", "#d4c8f6"][i % 4];
    ctx.globalAlpha = .5 + .35 * Math.sin(phase);
    const size = i % 4 ? 1 : 2;
    ctx.fillRect(x, y, size, size);
    if (i % 19 === 0) {
      ctx.fillRect(x - 2, y, 5, 1);
      ctx.fillRect(x, y - 2, 1, 5);
    }
  }
  ctx.globalAlpha = 1;
}

function nameTag(target, dx, dy) {
  const selected = target.id === "Jefe";
  const x = Math.round(dx + target.labelX);
  const y = Math.round(dy + target.labelY) - 11;
  ctx.font = "bold 12px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = selected ? "#f7d19a" : "#30233f";
  ctx.strokeStyle = selected ? "#54384b" : "#c7b2da";
  ctx.beginPath();
  ctx.roundRect(x - 19.5, y - 9.5, 39, 19, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = selected ? "#2e203c" : "#fff8ec";
  ctx.fillText(target.name, x, y + 4);
}

function draw() {
  if (time > 0) schedule();
  const targets = OfficeArt.render(scene, team, "Jefe", time / frameMs, true, looks);
  const dx = (view.width - scene.width) / 2;
  const dy = (view.height - scene.height) / 2;
  stars();
  ctx.drawImage(scene, dx, dy);
  for (const target of targets) {
    if (["Jefe", "Ada", "Ivo", "Teo"].includes(target.id)) nameTag(target, dx, dy);
  }
}

async function main() {
  const { width, height } = view;
  const frameBytes = width * height * 4;
  const pixels = Buffer.allocUnsafe(frameBytes * frames);
  for (let i = 0; i < frames; i++) {
    time = i * frameMs;
    draw();
    view.data().copy(pixels, frameBytes * i);
  }
  // A route that is still in progress would make the character jump at the seam.
  for (const { place, index } of residents) {
    assert.equal(place.route.length, 0);
    assert.equal(place.goal.action, cast[index][2]);
  }

  const gif = await sharp(pixels, {
    raw: { width, height: height * frames, pageHeight: height, channels: 4 },
  }).gif({
    loop: 0, delay: Array(frames).fill(frameMs), dither: 0, effort: 3, interPaletteMaxError: 256,
  }).toBuffer();
  const meta = await sharp(gif, { animated: true }).metadata();
  assert.equal(meta.pages, frames);
  assert.equal(meta.pageHeight, height);
  assert.equal(meta.loop, 0);
  assert.equal(meta.delay.reduce((sum, ms) => sum + ms, 0), duration);
  fs.mkdirSync(path.join(root, "docs"), { recursive: true });
  fs.writeFileSync(path.join(root, "docs", "office.gif"), gif);
  console.log(`docs/office.gif (${width} × ${height}, ${frames} frames, ${gif.length} bytes)`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
