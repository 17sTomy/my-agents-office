"use strict";

// Coordinates are measured in floor tiles. The map and character sprites share this grid.
const OfficeLife = (() => {
  const visits = [
    { action: "console", label: "Consola", u: 11.48, v: 3.51, seat: true },
    { action: "coffee", label: "Café", u: 13.92, v: 6.09 },
    { action: "pinball", label: "Flipper", u: 5.25, v: 11.97 },
    { action: "beer", label: "Cerveza", u: 10.86, v: 7.23, seat: true },
    { action: "pool", label: "Billar", u: 6.96, v: 14.35 },
    { action: "blackjack", label: "Blackjack", u: 14.5, v: 12.64 },
    { action: "sleep", label: "Siesta", u: 8.77, v: 3.51, seat: true },
    { action: "bowling", label: "Bowling", u: 1.25, v: 15.32 },
    { action: "slots", label: "Tragamonedas", u: 10.63, v: 11.76 },
    { action: "tv", label: "Mirando TV", u: 10.12, v: 3.51, seat: true },
    { action: "roulette", label: "Ruleta", u: 11.1, v: 15.5 },
  ];
  const desks = Array.from({ length: 9 }, (_, index) => {
    const u = .75 + index % 3 * 2.28;
    const v = .88 + Math.floor(index / 3) * 2.63;
    return { u, v, seat: { action: "work", u: u + .72, v: v + 1.38, seat: true } };
  });
  const obstacles = [
    ...desks.map(({ u, v }) => [u - .1, u + 1.58, v - .1, v + .98]),
    [8.04, 12.35, 2.52, 3.16], [12.1, 15.5, 0, .89], [13.03, 14.39, 2.63, 3.52],
    [9.9, 12.85, 5.41, 6.54], [14.73, 16, 5, 8.65], [8.3, 9.45, 5.05, 6.23],
    [.35, 2.15, 10, 14.85], [3.2, 5.9, 10, 11.55], [3.44, 6.62, 13.25, 15.04],
    [9.14, 12.12, 10, 11.26], [13.18, 15.56, 10.26, 12.18], [9.66, 12.98, 13.32, 15.10],
    [0, 6.72, 8.65, 9.05], [9.05, 15.95, 8.85, 9.03],
    [7.49, 7.68, 0, 2.92], [7.49, 7.68, 5.25, 7.49],
    [8.08, 12.04, 4.72, 4.93], [7.95, 8.07, 10.62, 12.17], [7.95, 8.07, 13.62, 16],
  ];

  // Quarter-tile paths are computed only when the activity changes.
  const stride = 65;
  const cells = stride * stride;
  const passable = new Uint8Array(cells);
  for (let key = 0; key < cells; key++) {
    const u = key % stride / 4, v = Math.floor(key / stride) / 4;
    if (u < .25 || u > 15.75 || v < .25 || v > 15.75) continue;
    if (!obstacles.some(([a,b,c,d]) => u >= a - .13 && u <= b + .13 && v >= c - .13 && v <= d + .13)) passable[key] = 1;
  }
  function cell({ u, v }) {
    return Math.round(u * 4) + Math.round(v * 4) * stride;
  }

  function route(start, goal) {
    const first = cell(start), end = cell(goal);
    if (first === end) return [goal];
    const queue = new Int16Array(cells);
    const previous = new Int16Array(cells);
    let head = 0, tail = 0;
    queue[tail++] = first;
    previous[first] = -1;
    while (head < tail && !previous[end]) {
      const current = queue[head++];
      for (const next of [current - 1, current + 1, current + stride, current - stride]) {
        if (previous[next] || (!passable[next] && next !== end)) continue;
        previous[next] = current;
        queue[tail++] = next;
      }
    }
    if (!previous[end]) return [goal];
    const path = [goal];
    for (let key = end; previous[key] !== first; key = previous[key]) {
      const turn = previous[key];
      if (key - turn !== turn - previous[turn]) path.push({ u: turn % stride / 4, v: Math.floor(turn / stride) / 4 });
    }
    return path.reverse();
  }

  function walk(place, elapsed) {
    let budget = Math.min(.65, elapsed * .0036);
    while (place.route.length && budget > 0) {
      const next = place.route[0];
      const du = next.u - place.u, dv = next.v - place.v;
      const distance = Math.hypot(du, dv);
      if (distance <= budget) {
        place.u = next.u;
        place.v = next.v;
        place.route.shift();
        budget -= distance;
      } else {
        place.u += du * budget / distance;
        place.v += dv * budget / distance;
        break;
      }
    }
  }

  const people = new Map();
  const working = session => ["leyendo", "editando", "ejecutando", "a_full"].includes(session.state);
  const waiting = session => ["cola", "cafe", "esperando"].includes(session.state);
  function update(sessions, now, animate, closed) {
    const ids = new Set(sessions.map(row => row.id));
    for (const id of people.keys()) if (!ids.has(id)) people.delete(id);
    const reserved = new Set();
    const seats = new Map();
    const workers = sessions.filter(working);
    const byId = new Map();
    for (const [index, row] of sessions.entries()) {
      const place = people.get(row.id);
      if (place && place.closed === closed && place.mode === "idle" && !working(row) && !waiting(row)) {
        reserved.add(place.goal);
      }
      byId.set(row.id, index);
    }
    const residents = [];
    for (const session of sessions) {
      const index = byId.get(session.id);
      const mode = closed ? "night" : working(session) ? "work" : waiting(session) ? "wait" : "idle";
      let place = people.get(session.id);
      const fresh = !place || place.closed !== closed;
      if (fresh) {
        place = { u: 7.4, v: 8.2, route: [], at: now, mode: "", next: session.coordinator ? 0 : (index * 3 + 2) % visits.length, closed };
        people.set(session.id, place);
      }
      let goal = place.goal;
      if (mode === "night") goal = visits[0];
      if (mode === "work") {
        const desk = desks[workers.indexOf(session)];
        if (desk) seats.set(desk, session);
        goal = desk?.seat || { action: "work", u: 7.08, v: 1 + workers.indexOf(session) % 8 };
      }
      if (mode === "wait") {
        goal = visits.find(item => item.action === "coffee" && !reserved.has(item))
          || { action: "coffee", u: 12.21, v: 7.21, seat: true };
      }
      const rotate = animate && !place.route.length && now >= place.until;
      if (mode === "idle" && (mode !== place.mode || rotate)) {
        for (let offset = 0; offset < visits.length; offset++) {
          const choice = (place.next + offset) % visits.length;
          if (reserved.has(visits[choice])) continue;
          goal = visits[choice];
          place.next = (choice + 1) % visits.length;
          break;
        }
        if (!goal || goal.action === "work") goal = { action: "break", label: "Descanso", u: 7.18, v: 1 + index % 7 };
      }
      reserved.add(goal);
      if (fresh || !animate || mode === "night") {
        place.u = goal.u;
        place.v = goal.v;
        place.route = [];
      } else if (place.goal?.u !== goal.u || place.goal?.v !== goal.v) {
        place.route = route(place, goal);
      }
      if (place.mode !== mode || place.goal !== goal) place.until = 0;
      place.goal = goal;
      place.mode = mode;
      walk(place, now - place.at);
      if (!place.route.length && !place.until) place.until = now + 5400 + (index * 1371 % 3700);
      place.at = now;
      residents.push({ session, place, index, action: place.route.length ? "walk" : goal.action });
    }
    return { residents, seats };
  }

  return { desks, update };
})();
