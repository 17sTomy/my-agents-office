"use strict";

const GamingDesks = (() => {
  const ink = "#18192f";
  const graphite = ["#585373", "#36334f", "#242740"];
  const silver = ["#d6deef", "#939bbb", "#68779c"];
  const crystal = ["#405577", "#203353", "#1d2440"];
  const themes = [
    ["#5cebdc", "#7395ff", "#df7bf6"],
    ["#ff8d77", "#eb6fd3", "#a397ff"],
    ["#9de781", "#48e6db", "#749ef5"],
  ];

  // A panel faces the player's chair. A slight bend pulls the sides of the wide screen forward.
  function display(scene, u, v, width, bottom, height, theme, active, time, style) {
    const { at, poly } = scene;
    const bend = width > 1 ? .19 : 0;
    function point(t, h) {
      return at(u + width * t, v + (2 * t - 1) ** 2 * bend, bottom + h);
    }
    function strip(start, end, h, size, color) {
      const mid = (start + end) / 2;
      poly([point(start, h), point(mid, h), point(end, h),
        point(end, h - size), point(mid, h - size), point(start, h - size)], color);
    }
    strip(0, 1, height + 1, height + 1, "#9092ad");
    strip(0, 1, height, height + 1, ink);
    const border = width < .7 ? .09 : .05;
    strip(border, 1 - border, height - 1, height - 3, active ? "#252248" : "#2b304d");
    strip(.43, .57, 1, 1, active ? theme[0] : "#657a91");
    if (!active) {
      // A low-contrast pixel skyline on the standby screen.
      for (let i = 0; i < 7; i++) {
        const size = 2 + (i * 7 + style * 3) % 5;
        strip(.1 + i * .115, .21 + i * .115, size + 2, size, i % 2 ? "#49557c" : "#3e4267");
      }
      strip(.65, .74, height - 3, 2, "#92a0d1");
    } else if (style === 0) {
      strip(border, 1 - border, height - 2, height * .43, "#5b4289");
      strip(border, 1 - border, height * .51, 3, theme[2]);
      // Sunset between two angular ridgelines.
      strip(.44, .60, 13, 5, "#ffce85");
      strip(.39, .65, 12, 3, "#ffb085");
      poly([point(.07, 2), point(.07, 6), point(.22, 11), point(.52, 4),
        point(.76, 10), point(.94, 5), point(.94, 2)], "#25305f");
      strip(.32, .68, 4, 1, theme[0]);
      strip(.14 + (time % 2800) / 4600, .22 + (time % 2800) / 4600, 15, 1, "#d7eeff");
    } else if (style === 1) {
      for (let i = 0; i < 4; i++) {
        const start = i === 1 || i === 2 ? .29 : .15;
        strip(start, .81 - i % 2 * .21, height - 3 - i * 3, 1.25, theme[i % 3]);
      }
      if (Math.floor(time / 590) % 2 === 0) strip(.7, .82, height - 12, 2, "#fff6c8");
    } else {
      for (let i = 0; i < 5; i++) {
        const h = 5 + Math.round(3 * Math.sin(i * 2 + time / 510));
        strip(.13 + i * .155, .24 + i * .155, h + 3, h, theme[i % 3]);
      }
    }
  }

  function fan(scene, u, v, h, color, phase) {
    const { at, box } = scene;
    const [x, y] = at(u, v, h);
    box(x - 3, y - 3, 7, 7, ink);
    box(x - 2, y - 3, 4, 1, color);
    box(x - 2, y + 3, 4, 1, color);
    box(x - 3, y - 2, 1, 5, color);
    box(x + 2, y - 2, 1, 5, color);
    box(x - 1, y - 1, 2, 2, "#d2e6ff");
    const turn = Math.floor(phase / 125) % 4;
    const dx = [-1, 0, 1, 1][turn];
    const dy = [1, 2, 1, 0][turn];
    box(x + dx, y + dy, 1, 1, color);
    box(x - dx - 1, y - dy, 1, 1, color);
  }

  function tower(scene, u, v, theme, time) {
    const { at, box, slab, poly } = scene;
    slab(u, v, .35, .72, 46, 26, graphite);
    // Transparent side panel with cooling pipes, a lit GPU and an exhaust fan.
    const side = (depth, height) => at(u + .35, v + depth, height);
    poly([side(.05, 44), side(.66, 44), side(.66, 23), side(.05, 23)], "#172842", ink);
    poly([side(.07, 43), side(.43, 43), side(.07, 28)], "#42608a");
    poly([side(.09, 33), side(.53, 33), side(.53, 30), side(.09, 30)], "#75648f");
    poly([side(.09, 32), side(.49, 32), side(.49, 31), side(.09, 31)], theme[1]);
    poly([side(.09, 25), side(.61, 25), side(.61, 24), side(.09, 24)], theme[0]);
    fan(scene, u + .35, v + .24, 39, theme[2], time);
    for (let i = 0; i < 3; i++) {
      fan(scene, u + .19, v + .72, 41 - 8 * i, theme[i], time + i * 85);
    }
    const [x, y] = at(u + .19, v + .38, 47);
    box(x, y, 3, 1, theme[0]);
  }

  function keyboard(scene, u, v, theme, time, laptop) {
    const { at, slab, poly, box } = scene;
    const depth = laptop ? .44 : .27;
    slab(u, v, .73, depth, 22, 2, laptop ? silver : graphite);
    const step = Math.floor(time / 530);
    for (let row = 0; row < 3; row++) {
      const line = v + .03 + row * .075;
      for (let block = 0; block < 4; block++) {
        const x = u + .04 + block * .17;
        const color = theme[(block + step) % 3];
        poly([at(x, line, 22), at(x + .14, line, 22), at(x + .14, line + .048, 22), at(x, line + .048, 22)], color);
      }
    }
    if (laptop) {
      poly([at(u + .21, v + .28, 22), at(u + .43, v + .28, 22),
        at(u + .43, v + .39, 22), at(u + .21, v + .39, 22)], "#647091");
    }
    const [mx, my] = at(u + .86, v + depth - .08, 22);
    box(mx - 2, my - 1, 5, 4, ink);
    box(mx - 1, my - 2, 3, 4, "#d6dce7");
    box(mx - 1, my, 1, 1, theme[1]);
  }

  function chair(scene, u, v, color, laptop) {
    const { at, slab, poly, box } = scene;
    const [x, y] = at(u, v);
    box(x - 1, y - 10, 3, 10, "#4f455d");
    for (const [dx, dy] of [[-10, -1], [9, -3], [4, 4], [-6, 3]]) {
      poly([[x, y - 3], [x + dx, y + dy], [x, y]], "#504662", ink);
      box(x + dx - 1, y + dy, 3, 3, ink);
    }
    slab(u - .28, v - .24, .56, .5, 11, 4, graphite);
    const point = (offset, h) => at(u + offset, v + .24 + h / 270, h);
    const high = laptop ? 26 : 31;
    poly([point(-.25, 10), point(-.33, high - 7), point(-.19, high),
      point(.19, high), point(.33, high - 7), point(.25, 10)], laptop ? "#556882" : "#37374d", ink);
    for (const side of [-1, 1]) {
      poly([point(.25 * side, 12), point(.3 * side, high - 7), point(.14 * side, high - 4),
        point(.17 * side, high - 9)], color);
      slab(u + side * .31 - .04, v - .17, .08, .33, 15, 2, graphite);
    }
    if (laptop) {
      for (let h = 14; h < high - 2; h += 3) {
        poly([point(-.15, h), point(.15, h), point(.15, h - 1), point(-.15, h - 1)], "#8094a6");
      }
    } else {
      poly([point(-.14, high - 2), point(.14, high - 2), point(.12, high - 6), point(-.12, high - 6)], ink);
      const [px, py] = point(0, high - 4);
      box(px - 1, py, 3, 1, color);
    }
  }

  function render(scene, u, v, index, active, time) {
    const { slab, at, poly, box, floor } = scene;
    const column = index % 3;
    const row = Math.floor(index / 3);
    const type = (column + row) % 3;
    const laptop = type === 2;
    const colors = themes[(column + 2 * row) % themes.length];
    const theme = active ? colors : ["#7d9ab5", "#957caa", "#748ba2"];
    const clock = active ? time : 0;
    const finish = laptop ? silver : graphite;
    floor(u + .07, v + .11, 1.48, .89, "#40274148");
    for (const leg of [.09, 1.32]) {
      slab(u + leg, v + .14, .12, .76, 3, 3, finish);
      slab(u + leg, v + .36, .12, .26, 17, 14, finish);
    }
    slab(u, v, 1.55, 1, 20, 4, finish);
    poly([at(u + .04, v + 1, 19), at(u + 1.51, v + 1, 19),
      at(u + 1.51, v + 1, 18), at(u + .04, v + 1, 18)], theme[0]);
    slab(u + .15, v + .47, .96, .46, 20.4, .4, crystal, ink);
    if (laptop) {
      display(scene, u + .25, v + .39, .76, 22, 16, theme, active, clock, 2);
      keyboard(scene, u + .26, v + .4, theme, clock, true);
      slab(u + 1.16, v + .13, .22, .23, 29, 9, graphite);
      const [x, y] = at(u + 1.27, v + .36, 25);
      box(x - 2, y - 2, 4, 4, ink);
      box(x - 1, y - 1, 2, 2, theme[0]);
    } else {
      slab(u + .34, v + .14, .52, .25, 22, 2, graphite);
      slab(u + .51, v + .19, .13, .09, 29, 7, silver);
      if (type === 0) {
        display(scene, u + .02, v + .13, 1.13, 25, 18, theme, active, clock, 0);
      } else {
        display(scene, u + .02, v + .26, .54, 25, 17, theme, active, clock, 1);
        display(scene, u + .59, v + .26, .54, 25, 17, theme, active, clock, 2);
      }
      tower(scene, u + 1.16, v + .08, theme, clock);
      keyboard(scene, u + .22, v + .61, theme, clock, false);
    }
    chair(scene, u + .72, v + 1.38, colors[0], laptop);
  }

  return { render };
})();
