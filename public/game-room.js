"use strict";

const GameRoom = (() => {
  const ink = "#2b1c38";
  const brass = ["#ffe1a0", "#df9851", "#ac5454"];
  const walnut = ["#bd735c", "#844252", "#633046"];
  const lacquer = ["#805581", "#593f6a", "#413052"];
  const ruby = ["#ff826e", "#c44857", "#823555"];
  const cyan = ["#68dfda", "#389ebd", "#385b90"];
  const light = "#fff6da";

  function tile(scene, u, v, w, d, height, fill, border) {
    const { at, poly } = scene;
    poly([at(u, v, height), at(u + w, v, height), at(u + w, v + d, height), at(u, v + d, height)], fill, border);
  }

  function panel(scene, u, v, w, height, size, fill, border) {
    const { at, poly } = scene;
    poly([at(u, v, height), at(u + w, v, height), at(u + w, v, height - size), at(u, v, height - size)], fill, border);
  }

  function carpet({ floor }, u, v, w, d, colors) {
    floor(u, v, w, d, colors[2], ink);
    floor(u + .07, v + .07, w - .14, d - .14, colors[0]);
    floor(u + .13, v + .13, w - .26, d - .26, colors[1]);
    for (let i = .23; i < w - .2; i += .3) {
      floor(u + i, v + d - .29, .09, .09, colors[0]);
      floor(u + i, v + .2, .09, .09, colors[0]);
    }
  }

  function ball({ box, at }, u, v, height, color, radius) {
    const [x, y] = at(u, v, height + radius);
    const diameter = radius * 2;
    box(x - radius + 1, y + radius - 1, diameter, 2, "#2417337a");
    box(x - radius + 1, y - radius, diameter - 2, diameter, ink);
    box(x - radius, y - radius + 1, diameter, diameter - 2, ink);
    box(x - radius + 1, y - radius + 1, diameter - 2, diameter - 2, color);
    box(x - 1, y - radius + 1, 2, 1, light);
  }

  function bowling(scene, time) {
    const { slab, box, at, poly } = scene;
    const phase = time % 4600;
    slab(.35, 10, 1.8, 4.85, 4, 4, lacquer);
    for (let i = 0; i < 8; i++) {
      tile(scene, .53 + i * .18, 10.17, .18, 4.64, 4, i % 2 ? "#eab877" : "#ffd592");
    }
    for (const rail of [.36, 2.02]) {
      slab(rail, 10, .12, 4.85, 6, 2, cyan);
    }
    tile(scene, .54, 14.48, 1.42, .06, 4, "#ad5950");
    for (let i = -2; i <= 2; i++) {
      const u = 1.25 + i * .23;
      const v = 13.5 + Math.abs(i) * .13;
      poly([at(u, v, 4), at(u - .055, v + .15, 4), at(u + .055, v + .15, 4)], "#935554");
    }
    // The illuminated pinsetter sweeps the deck after the pins tumble.
    slab(.35, 10, 1.8, .21, 30, 26, lacquer);
    panel(scene, .42, 10.22, 1.66, 26, 20, "#251d43", ink);
    for (let i = 0; i < 10; i++) {
      const [x, y] = at(.53 + i * .16, 10.22, 23);
      const lit = (phase > 2060 && phase < 3900) || Math.floor(time / 180) % 10 === i;
      box(x - 1, y, 3, 3, lit ? "#ffe28c" : "#7099db");
    }
    const impact = 1950;
    const sweep = Math.max(0, Math.min(1, (phase - 3250) / 650));
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 4 - row; i++) {
        const offset = i - (3 - row) / 2;
        if (phase >= 3900 && phase < 4210) continue;
        const fall = Math.min(1, Math.max(0, (phase - impact - (3 - row) * 70) / 280));
        const reset = phase >= 4210;
        const lean = reset ? 0 : fall;
        const shift = reset ? 0 : sweep;
        const [x, y] = at(1.25 + offset * (.28 + .08 * lean), 10.57 + row * .23 - shift * .44, 4);
        const direction = offset < 0 ? -1 : 1;
        const head = x + direction * lean * 6;
        const top = y - 12 + lean * 10;
        box(x - 2, y - 5, 5, 6, ink);
        box(x - 1, y - 5, 3, 5, light);
        box(Math.min(x, head) - 1, top + 2, 3 + Math.round(Math.abs(head - x)), Math.max(2, Math.round(y - top - 4)), "#fff9d9");
        box(head - 1, top, 3, 3, light);
        box(head - 1, top + 3, 3, 2, "#dc5065");
      }
    }
    if (phase < impact + 250) {
      const roll = phase / impact;
      const u = 1.25 - .24 * Math.sin(roll * Math.PI);
      const v = 14.59 - 3.31 * roll;
      ball(scene, u, v, 4, "#9e65eb", 5);
      const [x, y] = at(u, v, 9);
      box(x + Math.round(Math.cos(roll * 18) * 2), y, 2, 2, "#493071");
    } else if (phase >= 3250 && phase < 3900) {
      slab(.54, 11.5 - sweep * 1.23, 1.42, .07, 10, 6, ruby);
    }
  }

  function billiards(scene, time) {
    const { slab, at, box, poly } = scene;
    for (const u of [3.64, 6.18]) {
      for (const v of [13.45, 14.65]) {
        slab(u, v, .23, .23, 4, 4, brass);
        slab(u, v, .23, .23, 14, 10, walnut);
      }
    }
    slab(3.5, 13.31, 3.06, 1.66, 14, 6, walnut);
    slab(3.44, 13.25, 3.18, 1.79, 17, 3, brass);
    tile(scene, 3.56, 13.37, 2.94, 1.55, 17, "#226a62", ink);
    tile(scene, 3.63, 13.44, 2.8, 1.41, 17, "#38a989");
    for (const u of [3.61, 5.03, 6.45]) {
      for (const v of [13.43, 14.86]) {
        const [x, y] = at(u, v, 17);
        box(x - 3, y - 1, 6, 3, ink);
        box(x - 2, y - 2, 4, 1, "#453048");
      }
    }
    // The cue ball slows on impact. One of the colored balls drops into a corner pocket.
    const phase = time % 5200;
    const stroke = Math.min(1, phase / 920);
    const spread = Math.min(1, Math.max(0, (phase - 920) / 1700));
    const drift = spread * (2 - spread);
    const cue = 5.91 - stroke * 1.16 + drift * .20;
    ball(scene, cue, 14.35 - drift * .14, 17, light, 3);
    if (spread < 1) ball(scene, 4.57 - drift * .96, 14.35 + drift * .51, 17, "#ff6f65", 3);
    ball(scene, 4.37 - drift * .45, 14.24 - drift * .43, 17, "#fcbb46", 3);
    ball(scene, 4.4 + drift * .44, 13.98 - drift * .31, 17, "#4f7eff", 3);
    ball(scene, 5.49, 13.77, 17, "#201629", 3);
    ball(scene, 5.87, 14.59, 17, "#be59dc", 3);
    const recoil = Math.min(1, phase / 430, (5200 - phase) / 900);
    const tip = 6.05 + .42 * recoil;
    poly([at(6.9, 14.35, 22), at(tip, 14.35, 20), at(6.9, 14.35, 24)], "#fdd995", "#76414c");
  }

  function pinball(scene, u, colors, time) {
    const { at, box, slab, poly } = scene;
    for (const offset of [.12, .99]) {
      for (const v of [10.12, 11.32]) slab(u + offset, v, .11, .11, 16, 16, lacquer);
    }
    slab(u, 10, 1.22, 1.55, 22, 8, colors);
    slab(u, 10, 1.22, .24, 47, 25, lacquer);
    panel(scene, u + .07, 10.245, 1.08, 45, 19, colors[0], ink);
    panel(scene, u + .1, 10.25, 1.02, 42, 14, "#352453");
    const [x, y] = at(u + .61, 10.26, 35);
    const blink = Math.floor(time / 420) % 2 === 0;
    poly([[x - 2, y - 7], [x + 4, y - 7], [x, y - 1], [x + 4, y - 1], [x - 4, y + 7], [x - 1, y], [x - 5, y]], blink ? light : colors[0]);
    box(x - 10, y - 7, 2, 2, colors[0]);
    box(x + 8, y + 5, 2, 2, colors[0]);
    tile(scene, u + .1, 10.34, 1.02, 1.09, 22, "#342555", ink);
    for (const [dx, v] of [[.38, 10.62], [.82, 10.62], [.56, 10.91]]) {
      const [bx, by] = at(u + dx, v, 23);
      box(bx - 3, by - 1, 6, 4, colors[1]);
      box(bx - 2, by - 2, 4, 3, blink ? "#ffc968" : light);
    }
    for (const side of [-1, 1]) {
      const base = u + .61 + side * .36;
      const end = u + .61 + side * .08;
      poly([at(base, 11.18, 23), at(end, blink ? 11.22 : 11.42, 23), at(base, 11.25, 23)], "#fbe78d", "#eb8466");
    }
    const [bx, by] = at(u + .6 + .36 * Math.sin(time / 310), 10.84 + .41 * Math.sin(time / 435), 24);
    box(bx, by, 3, 3, "#b9dffa");
    box(bx, by, 2, 1, "#fff");
    panel(scene, u + .48, 11.56, .24, 20, 4, ink);
  }

  function slots(scene, u, colors, time) {
    const { at, slab, box } = scene;
    slab(u + .05, 10.1, .8, 1.09, 16, 16, lacquer);
    slab(u, 10, .9, .91, 42, 26, colors);
    slab(u, 10.89, .9, .37, 20, 5, brass);
    panel(scene, u + .04, 10.92, .82, 39, 17, ink);
    panel(scene, u + .1, 10.93, .7, 34, 10, light);
    const spin = time % 3700;
    for (let i = 0; i < 3; i++) {
      const offset = u + .18 + i * .24;
      const [x, y] = at(offset, 10.94, 29);
      const stop = 1200 + 360 * i;
      const color = ["#ef5555", "#fabd3a", "#397d80"][Math.floor(Math.min(spin, stop) / 120) % 3];
      box(x - 2, y - 1, 5, 3, color);
      box(x - 1, y - 2, 3, 5, color);
      box(x - 1, y - 2, 1, 1, "#fff");
      if (i < 2) panel(scene, offset + .115, 10.94, .035, 34, 10, "#954967");
    }
    slab(u + .08, 10.17, .73, .54, 48, 6, brass);
    panel(scene, u + .12, 10.72, .64, 47, 4, "#69354b");
    for (let i = 0; i < 4; i++) {
      const [x, y] = at(u + .18 + i * .15, 10.73, 46);
      box(x, y, 2, 2, (Math.floor(time / 240) + i) % 2 ? light : "#ff9668");
    }
    tile(scene, u + .26, 11.02, .36, .13, 20, ruby[1], ink);
    panel(scene, u + .17, 11.2, .52, 11, 3, ink);
    const [x, y] = at(u + .91, 10.66, 24);
    const lift = spin > 3300 ? 3 : 9;
    box(x, y - lift, 2, lift, "#f5c474");
    box(x - 1, y - lift - 2, 4, 4, "#ff7865");
  }

  function chips({ at, box }, u, v, height, color, count) {
    const [x, y] = at(u, v, height);
    for (let i = 0; i < count; i++) {
      box(x - 3, y - i * 2 - 1, 6, 3, ink);
      box(x - 2, y - i * 2 - 2, 5, 2, color);
      box(x - 1, y - i * 2 - 1, 1, 1, light);
    }
  }

  function blackjack(scene, time) {
    const { slab, at, box } = scene;
    slab(13.45, 10.52, 1.84, 1.4, 14, 14, walnut);
    slab(13.18, 10.26, 2.38, 1.92, 18, 5, brass);
    tile(scene, 13.26, 10.34, 2.22, 1.76, 18, "#253e49", ink);
    tile(scene, 13.34, 10.42, 2.06, 1.6, 18, "#227c77");
    slab(13.55, 10.55, .31, .42, 22, 4, ruby);
    tile(scene, 13.58, 10.58, .25, .36, 22, "#aa3154", light);
    const phase = time % 5400;
    const hand = [[14.04, 10.64], [14.34, 10.64], [13.92, 11.34], [14.22, 11.34], [14.52, 11.34]];
    for (let i = 0; i < hand.length; i++) {
      const progress = Math.min(1, (phase - i * 570) / 290);
      if (progress < 0) break;
      const u = 13.55 + progress * (hand[i][0] - 13.55);
      const v = 10.55 + progress * (hand[i][1] - 10.55);
      const h = 22 - progress * 3;
      tile(scene, u, v, .29, .43, h, light, ink);
      const [x, y] = at(u + .14, v + .21, h);
      box(x - 1, y - 1, 3, 3, i % 2 ? "#d44755" : ink);
    }
    chips(scene, 15.08, 11.22, 18, "#ea6150", 4);
    chips(scene, 14.94, 11.50, 18, "#f7cb66", 2);
    chips(scene, 13.62, 11.6, 18, "#69cafe", 3);
  }

  function roulette(scene, time) {
    const { at, box, poly, slab } = scene;
    slab(9.87, 13.52, 2.9, 1.38, 14, 14, walnut);
    slab(9.66, 13.32, 3.32, 1.78, 18, 5, brass);
    tile(scene, 9.78, 13.44, 3.08, 1.54, 18, "#246a68", ink);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        tile(scene, 11.32 + col * .23, 13.65 + row * .3, .23, .3, 18, (col + row) % 2 ? "#ce4c5b" : ink, "#dbaa74");
      }
    }
    chips(scene, 11.64, 14.57, 18, "#fac846", 3);
    chips(scene, 12.47, 14.37, 18, "#e75c64", 2);
    const [cx, cy] = at(10.57, 14.22, 21);
    const angle = Math.PI / 10;
    const wheel = (a, size) => [cx + size * Math.cos(a), cy + size * .5 * Math.sin(a)];
    for (let i = 0; i < 20; i++) {
      const a = time / 1900 + i * angle;
      const segment = (inner, outer, color) => poly([
        wheel(a, inner), wheel(a, outer), wheel(a + angle, outer), wheel(a + angle, inner),
      ], color);
      segment(19, 23, "#f1ba7b");
      segment(11, 19, i === 0 ? "#58d39a" : i % 2 ? "#dc4759" : "#2c2441");
      segment(0, 11, "#a8594b");
    }
    const [x, y] = wheel(-time / 540, 16);
    box(x - 1, y - 2, 3, 3, light);
    box(cx - 2, cy - 6, 4, 7, "#db8d49");
    box(cx - 5, cy - 7, 10, 2, "#ffde83");
    box(cx - 1, cy - 9, 2, 4, light);
  }

  function render(scene, draw, time) {
    carpet(scene, 3.03, 12.91, 4, 2.66, ["#eebc80", "#654576", "#413455"]);
    carpet(scene, 9.23, 12.99, 4.2, 2.76, ["#efab7d", "#953d5b", "#592c50"]);
    carpet(scene, 12.91, 9.98, 2.96, 2.62, ["#efab7d", "#953d5b", "#592c50"]);
    draw(11.8, () => bowling(scene, time));
    draw(14.45, () => pinball(scene, 3.2, cyan, time));
    draw(15.93, () => pinball(scene, 4.68, ruby, time + 840));
    draw(19.16, () => billiards(scene, time));
    for (const [index, color] of [ruby, lacquer, cyan].entries()) {
      const u = 9.14 + index * 1.03;
      draw(u + 11.08, () => slots(scene, u, color, time + index * 620));
    }
    draw(25.33, () => blackjack(scene, time + 3300));
    draw(25.53, () => roulette(scene, time));
  }

  return { render };
})();
