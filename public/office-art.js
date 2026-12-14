"use strict";

const OfficeArt = (() => {
  const TILE_X = 26;
  const TILE_Y = 13;
  const ROOM_WIDTH = 16;
  const BASE_DEPTH = 16;
  const EA = "#332735";
  let backdrop;

  const palette = {
    wood: ["#efbe89", "#c28160", "#9b5e4e"],
    darkWood: ["#a05f57", "#774350", "#533747"],
    metal: ["#a7c0c5", "#658594", "#475d76"],
    violet: ["#ae80ad", "#91668e", "#714b75"],
    mauve: ["#cb9aba", "#ae789e", "#875c86"],
    coral: ["#ed9a82", "#ce746c", "#a45958"],
    gold: ["#f8d59b", "#dca46e", "#b47455"],
    mint: ["#a3d6b7", "#74ab96", "#527f7a"],
    teal: ["#81bdaf", "#56978b", "#43757c"],
  };

  const outfits = [
    { hair: "#764138", hairLight: "#ae6350", skin: "#ecc19a", shade: "#c88970", top: "#5db69d", dark: "#368473", trim: "#fff1b4" },
    { hair: "#29263e", hairLight: "#554760", skin: "#c68469", shade: "#a85f51", top: "#54a5ed", dark: "#395794", trim: "#d8f6fd" },
    { hair: "#492f36", hairLight: "#885b52", skin: "#f3cbad", shade: "#d79581", top: "#fa7955", dark: "#aa3d4a", trim: "#ffe2aa" },
    { hair: "#423849", hairLight: "#70536a", skin: "#d89f80", shade: "#b87965", top: "#f7c661", dark: "#ac5649", trim: "#fff0ca" },
    { hair: "#513546", hairLight: "#854e64", skin: "#d2a27d", shade: "#a56657", top: "#d9789b", dark: "#a74e77", trim: "#ffdaa2" },
    { hair: "#bf6335", hairLight: "#ffb55a", skin: "#efac8e", shade: "#c97868", top: "#43769f", dark: "#3d4074", trim: "#e2ebdf" },
    { hair: "#4e3744", hairLight: "#935748", skin: "#a45c49", shade: "#813e3b", top: "#ac87e9", dark: "#694a9f", trim: "#feeac6" },
    { hair: "#56324a", hairLight: "#bc5d68", skin: "#ffdaab", shade: "#db9c78", top: "#50445c", dark: "#323044", trim: "#84f9c7" },
  ];
  const avatars = ["beard", "fade", "cap", "curly", "braids", "bob", "bun", "punk"];

  function box(ctx, x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), width, height);
  }

  function poly(ctx, points, fill, line) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
      ctx.strokeStyle = line;
      ctx.stroke();
    }
  }

  function plane(scene, vertices, fill, line) {
    poly(scene.ctx, vertices.map(([u, v, h]) => scene.at(u, v, h)), fill, line);
  }

  function slab(scene, u, v, w, d, h, thickness, colors, line = EA) {
    const a = [u, v, h], b = [u + w, v, h], c = [u + w, v + d, h], e = [u, v + d, h];
    const low = ([x, y]) => [x, y, h - thickness];
    plane(scene, [e, c, low(c), low(e)], colors[1], line);
    plane(scene, [b, c, low(c), low(b)], colors[2], line);
    plane(scene, [a, b, c, e], colors[0], line);
  }

  function floor(scene, u, v, w, d, color, edge) {
    plane(scene, [[u, v], [u + w, v], [u + w, v + d], [u, v + d]], color, edge);
  }

  function makeScene(ctx, depth) {
    const scene = {
      ctx, palette,
      at: (u, v, height = 0) => [24 + (depth + u - v) * TILE_X, 89 + (u + v) * TILE_Y - height],
      slab: (...args) => slab(scene, ...args),
      floor: (...args) => floor(scene, ...args),
      box: (...args) => box(ctx, ...args),
      poly: (...args) => poly(ctx, ...args),
    };
    return scene;
  }

  function wallPanel(scene, side, start, end, bottom, top, fill, edge) {
    const point = (p, h) => side === "left" ? [0, p, h] : [p, 0, h];
    plane(scene, [point(start, top), point(end, top), point(end, bottom), point(start, bottom)], fill, edge);
  }

  function windowWall(scene, start, size) {
    const end = start + size;
    wallPanel(scene, "left", start, end, 19, 66, "#3b334e", "#32233b");
    wallPanel(scene, "left", start + .1, end - .1, 22, 63, "#a49abe");
    wallPanel(scene, "left", start + .17, end - .17, 25, 60, "#7879a8");
    wallPanel(scene, "left", start + .17, end - .17, 27, 49, "#b092ae");
    wallPanel(scene, "left", start + .17, end - .17, 27, 37, "#d59d9d");
    for (let i = 0; i < 7; i++) {
      const p = start + .2 + i * (size - .4) / 7;
      wallPanel(scene, "left", p, p + .21, 25, 31 + (i * 7) % 12, i % 2 ? "#5d557c" : "#6d648c");
      if (i % 2) wallPanel(scene, "left", p + .04, p + .09, 28, 30, "#efc69a");
    }
    const mid = (start + end) / 2;
    wallPanel(scene, "left", mid - .04, mid + .04, 24, 61, "#e9c7c1");
    wallPanel(scene, "left", start + .14, end - .14, 22, 25, "#d4bac6");
    slab(scene, 0, start - .07, .15, size + .14, 22, 3, palette.mauve);
  }

  function poster(scene, start, end, color) {
    wallPanel(scene, "right", start, end, 26, 57, "#3a2f46", "#2b2032");
    wallPanel(scene, "right", start + .08, end - .08, 28, 55, "#f2d2a9");
    wallPanel(scene, "right", start + .15, end - .15, 31, 52, color);
    wallPanel(scene, "right", start + .19, start + .34, 44, 49, "#ffe0b2");
    plane(scene, [[start + .15, 0, 32], [start + .46, 0, 45], [end - .15, 0, 34], [end - .15, 0, 31]], "#5c577a");
    plane(scene, [[start + .15, 0, 32], [start + .36, 0, 38], [end - .15, 0, 31]], "#536c7a");
  }

  function rug(scene, u, v, w, d, trim, main, inlay) {
    floor(scene, u, v, w, d, trim, "#744a64");
    floor(scene, u + .09, v + .09, w - .18, d - .18, inlay);
    floor(scene, u + .16, v + .16, w - .32, d - .32, main);
    for (let i = .29; i < w - .23; i += .24) {
      floor(scene, u + i, v + .25, .07, .11, inlay);
      floor(scene, u + i, v + d - .34, .07, .11, inlay);
    }
  }

  function buildRoom(scene, depth) {
    plane(scene, [[0, 0, -10], [ROOM_WIDTH + .22, 0, -10], [ROOM_WIDTH + .3, depth + .35, -10], [0, depth + .26, -10]], "#120f21");
    slab(scene, 0, 0, ROOM_WIDTH, depth, 0, 10, ["#bd8e75", "#886377", "#5c4a6b"]);
    for (let v = 0; v < depth; v++) {
      for (let u = 0; u < ROOM_WIDTH; u++) {
        if (v >= 9) {
          const casino = u >= 8;
          const colors = casino ? ["#864766", "#8c4969"] : ["#404673", "#474b7f"];
          floor(scene, u, v, 1, 1, colors[(u + v) % 2], casino ? "#733c5a" : "#363e69");
          floor(scene, u + .44, v + .44, .12, .12, casino ? "#d48a81" : "#6e75a6");
        } else if (u < 8) {
          const boards = ["#d9a275", "#e5b287", "#cf936d", "#deaa81", "#e7b78b"];
          for (let strip = 0; strip < 2; strip++) {
            const y = v + strip / 2;
            floor(scene, u, y, 1, .5, boards[(u * 3 + v + strip * 2) % boards.length], "#bb886b");
            floor(scene, u + .16 + .13 * strip, y + .19, .34, .024, "#f3c596");
          }
        } else if (v < 5) {
          floor(scene, u, v, 1, 1, (u + v) % 2 ? "#d1a0ba" : "#c595b6", "#b88ca9");
        } else {
          floor(scene, u, v, 1, 1, (u + v) % 2 ? "#8bc2b1" : "#bdd8c5", "#7ba99f");
        }
      }
    }
    floor(scene, 7.94, 0, .12, depth, "#e8c4a0", "#a67569");
    floor(scene, 8, 4.96, 8, .11, "#ead4b7", "#a77d87");
    floor(scene, 0, 8.93, 16, .14, "#efd2a0", "#7a4d64");

    for (const [side, extent] of [["left", depth], ["right", ROOM_WIDTH]]) {
      wallPanel(scene, side, 0, extent, 0, 76, side === "left" ? "#9184aa" : "#bc9cb9", "#504060");
      wallPanel(scene, side, 0, extent, 0, 14, side === "left" ? "#6d648f" : "#946e9e");
      wallPanel(scene, side, 0, extent, 12, 15, side === "left" ? "#afa0c4" : "#d8b0c5");
      wallPanel(scene, side, 0, extent, 73, 76, side === "left" ? "#b3a3c6" : "#dbc0d2");
    }
    for (let v = .55; v < 9; v += 2.82) windowWall(scene, v, 2.13);
    wallPanel(scene, "left", 9, 16, 0, 73, "#36345a");
    wallPanel(scene, "left", 9, 16, 62, 66, "#795595");
    wallPanel(scene, "left", 9, 16, 61, 63, "#f598cf");
    wallPanel(scene, "left", 9, 16, 18, 21, "#68d7ce");
    for (let k = 0; k < 7; k++) {
      const v = 9.52 + k;
      const h = 42 + (k % 2 ? -4 : 4);
      const color = ["#f4ae71", "#62e6df", "#ed77ac"][k % 3];
      for (const [size, fill] of [[.34, color], [.22, "#39315a"]]) {
        plane(scene, [[0,v,h+size*34],[0,v+size,h],[0,v,h-size*34],[0,v-size,h]],fill);
      }
    }
    poster(scene, .84, 2.34, "#aa9dbd");
    poster(scene, 2.58, 3.73, "#d1959d");
    poster(scene, 6.58, 8.58, "#7daab3");
    poster(scene, 9.03, 10.01, "#b58db3");

    rug(scene, 8.18, .92, 7.25, 3.56, "#8e648c", "#875986", "#dca6b1");
    rug(scene, 10, 6.36, 3.05, 1.45, "#d2b797", "#a28d94", "#efdaa9");
  }

  function roomDividers(scene, draw) {
    const partitions = [
      [7.49, .02, .19, 2.9], [7.49, 5.25, .19, 2.24], [8.08, 4.72, 3.96, .21],
      [.01, 8.72, 6.71, .22], [9.05, 8.81, 6.9, .2],
      [7.95, 10.62, .16, 1.55], [7.95, 13.62, .16, 2.34],
    ];
    for (const [u, v, w, d] of partitions) {
      const order = u + v + (w + d) / 2;
      draw(order, () => {
        slab(scene, u, v, w, d, 11, 11, palette.darkWood);
        slab(scene, u - .018, v - .018, w + .036, d + .036, 14, 3, palette.gold);
        const tint = v > 8 ? "#f58cb5" : "#9ce7c6";
        slab(scene, u, v, w, d, 9, 1, [tint, tint, tint], null);
        for (const end of [0, 1]) {
          const x = u + Math.max(0,w - .2) * end;
          const y = v + Math.max(0,d - .2) * end;
          slab(scene, x, y, .2, .2, 16, 16, palette.darkWood);
          slab(scene, x, y, .2, .2, 19, 3, palette.gold);
        }
      });
    }
  }

  function kitchen(scene, draw) {
    draw(22.5, () => coffeeBar(scene, 14.78, 5.2));
    // Enamel fridge, freezer handles and magnets.
    draw(14.3, () => {
      const white = ["#fff5d8", "#e6dbd1", "#b2a6b7"];
      slab(scene, 8.38, 5.19, .91, .84, 34, 34, white);
      slab(scene, 8.38, 5.19, .91, .84, 52, 17, white);
      for (const h of [30, 46]) slab(scene, 9.03, 6.04, .1, .08, h, 9, palette.metal);
      slab(scene, 8.53, 6.04, .2, .02, 45, 5, palette.coral);
      slab(scene, 8.69, 6.04, .17, .02, 40, 4, palette.teal);
    });
    draw(17.2, () => {
      slab(scene, 10, 5.59, 2.64, .72, 18, 18, palette.teal);
      slab(scene, 9.91, 5.48, 2.89, .95, 22, 4, palette.gold);
      for (let i = 0; i < 3; i++) {
        slab(scene, 10.1 + i * .8, 6.33, .65, .02, 15, 11, palette.mint);
        slab(scene, 10.29 + i * .8, 6.36, .25, .04, 13, 1, palette.metal);
      }
      // Bottles, tap, two glasses and a bowl of fruit.
      for (const [i, color] of ["#357564","#a96139","#347262"].entries()) {
        const [x, y] = scene.at(10.15 + i * .23, 5.89, 22);
        scene.box(x - 2, y - 9, 5, 9, ink);
        scene.box(x - 1, y - 13, 3, 5, ink);
        scene.box(x - 1, y - 8, 3, 7, color);
        scene.box(x - 1, y - 6, 3, 3, "#ffe797");
      }
      slab(scene, 10.8, 5.81, .36, .29, 24, 2, palette.metal);
      slab(scene, 10.88, 5.9, .14, .13, 39, 15, palette.metal);
      slab(scene, 10.8, 5.96, .27, .18, 36, 4, palette.gold);
      for (const u of [11.39, 11.69]) slab(scene, u, 6.05, .17, .17, 29, 7, palette.coral);
      slab(scene, 12, 5.74, .46, .34, 26, 4, palette.teal);
      const [x,y] = scene.at(12.19, 5.87, 26);
      scene.box(x-5, y-4, 5, 5, "#df5744");
      scene.box(x+1, y-3, 5, 5, "#ffc456");
      scene.box(x-1, y-7, 4, 5, "#93c668");
    });
    for (const u of [10.86, 12.21]) draw(u + 6.99, () => stool(scene, u - .25, 6.99));
  }

  function television(scene, time) {
    const { ctx } = scene;
    slab(scene, 12.22, .08, 3.18, .75, 17, 17, palette.darkWood);
    slab(scene, 12.15, .04, 3.3, .82, 20, 3, palette.wood);
    for (const u of [12.42, 14.75]) slab(scene, u, .28, .24, .33, 25, 5, palette.metal);
    const [x,y] = scene.at(12.14, .42, 69);
    ctx.save();
    ctx.transform(1, .5, 0, 1, x, y);
    box(ctx, 0, 0, 85, 45, "#160f2d");
    box(ctx, 2, 2, 81, 41, "#634699");
    box(ctx, 2, 12, 81, 11, "#e8729e");
    box(ctx, 2, 21, 81, 21, "#28274a");
    box(ctx, 31, 8, 17, 12, "#ffd980");
    box(ctx, 34, 6, 11, 2, "#ffebb6");
    for (let i = 0; i < 16; i++) {
      const h = 4 + i * 17 % 9;
      box(ctx, 2 + i * 5, 24 - h, 5, h, i % 2 ? "#56447c" : "#403368");
      box(ctx, 4 + i * 5, 26 - h, 1, 2, "#f2a4bc");
    }
    poly(ctx, [[37,21],[47,21],[73,42],[9,42]], "#545179", "#64e6f3");
    for (let row = 0; row < 4; row++) {
      const k = (row + time / 340) % 4;
      box(ctx, 41, 22 + k * 4.1, 2, 1 + Math.floor(k), "#ffce9a");
    }
    const car = Math.round(36 + 8 * Math.sin(time / 780));
    box(ctx, car - 1, 33, 14, 6, "#22182f");
    box(ctx, car + 2, 30, 8, 4, "#f8869e");
    box(ctx, car + 3, 31, 6, 2, "#7ee1ff");
    box(ctx, car, 34, 12, 3, "#ed4c80");
    box(ctx, car + 1, 35, 2, 1, "#fff0ac");
    box(ctx, car + 9, 35, 2, 1, "#fff0ac");
    ctx.restore();
    // Slim white console with a dark core and blue power strip.
    slab(scene, 15.56, .21, .23, .46, 29, 29, palette.metal);
    for (const u of [15.52,15.78]) slab(scene, u, .18, .07, .54, 31, 31, ["#fff4dc","#e1daed","#a3b3d2"]);
    slab(scene, 15.65, .69, .05, .05, 27, 14, ["#75efff","#75efff","#75efff"], null);
  }

  function livingRoom(scene, draw, time) {
    draw(10.9, () => sofa(scene, 8.1, 2.61, 3));
    draw(14.7, () => television(scene, time));
    draw(16.7, () => lowTable(scene, 13.1, 2.71));
    draw(16.85, () => plant(scene, 14.95, 1.72));
    draw(8.82, () => aquarium(scene, 8.14, .27));
    draw(10.14, () => plant(scene, 9.65, .46));
    draw(1.06, () => plant(scene, .17, .51));
    draw(8.56, () => plant(scene, .19, 8.04));
    draw(15.67, () => plant(scene, 6.17, 8.05));
  }

  function nightLights(scene) {
    const { ctx } = scene;
    const [x,y] = scene.at(12, 2, 21);
    const shade = ctx.createRadialGradient(x,y,24,x,y,200);
    shade.addColorStop(0, "rgba(28,33,106,.11)");
    shade.addColorStop(.5, "rgba(16,14,59,.48)");
    shade.addColorStop(1, "rgba(8,8,38,.84)");
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = shade;
    ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
    ctx.restore();
  }

  function sofa(scene, u, v, seats, high = false) {
    const w = seats * 1.42;
    slab(scene, u, v, w, .96, high ? 11 : 9, 8, palette.violet);
    slab(scene, u, v, w, .22, 24, 15, palette.violet);
    slab(scene, u, v + .1, .19, .8, 16, 7, palette.mauve);
    slab(scene, u + w - .2, v + .1, .2, .8, 16, 7, palette.mauve);
    for (let i = 0; i < seats; i++) {
      slab(scene, u + .22 + i * 1.36, v + .26, seats === 1 ? .98 : 1.18, .52, 11, 3, i % 2 ? palette.coral : palette.mauve);
    }
  }

  function lowTable(scene, u, v) {
    slab(scene, u + .08, v + .1, .8, .38, 9, 9, palette.darkWood);
    slab(scene, u, v, .96, .55, 12, 3, palette.wood);
    slab(scene, u + .12, v + .1, .32, .21, 14, 2, palette.coral);
    slab(scene, u + .52, v + .14, .17, .14, 16, 4, palette.mint);
  }

  function coffeeBar(scene, u, v) {
    slab(scene, u + .05, v, .77, 3.27, 22, 22, palette.teal);
    slab(scene, u, v - .05, .88, 3.39, 25, 4, palette.gold);
    slab(scene, u + .15, v + .13, .5, .61, 40, 15, palette.metal);
    slab(scene, u + .19, v + .24, .34, .29, 43, 3, palette.darkWood);
    slab(scene, u + .04, v + .39, .28, .31, 27, 2, palette.metal);
    slab(scene, u + .11, v + .47, .14, .14, 32, 5, palette.coral);
    for (const offset of [1.32, 1.62, 1.92]) {
      slab(scene, u + .19, v + offset, .16, .15, 30, 5, palette.mint);
    }
    slab(scene, u + .18, v + 2.55, .49, .38, 28, 3, palette.metal);
    const [x, y] = scene.at(u + .44, v + 2.63, 33);
    box(scene.ctx, x, y, 2, 6, "#d4ebdd");
    box(scene.ctx, x - 3, y, 4, 2, "#d4ebdd");
  }

  function stool(scene, u, v) {
    slab(scene, u + .15, v + .15, .18, .18, 10, 10, palette.metal);
    slab(scene, u, v, .48, .43, 13, 3, palette.coral);
  }

  function plant(scene, u, v) {
    const { ctx } = scene;
    slab(scene, u + .06, v + .05, .37, .34, 7, 7, palette.coral);
    slab(scene, u, v, .49, .44, 10, 3, palette.gold);
    const [x, y] = scene.at(u + .25, v + .22, 10);
    const stems = [[-8, -13, 4, 5], [-5, -17, 4, 7], [1, -23, 4, 9], [5, -12, 5, 5], [2, -11, 4, 7]];
    box(ctx, x - 1, y - 17, 2, 17, "#315b57");
    for (const [dx, dy, w, h] of stems) {
      box(ctx, x + dx, y + dy, w, h, "#467e69");
      box(ctx, x + dx + 1, y + dy, w - 1, 2, "#a2cb8e");
    }
  }

  function aquarium(scene, u, v) {
    const { ctx } = scene;
    slab(scene, u, v, .77, .56, 15, 15, palette.darkWood);
    slab(scene, u + .06, v + .051, .66, .46, 29, 13, ["#c0e3d7", "#5eb7ac", "#468c99"]);
    const [x, y] = scene.at(u + .21, v + .52, 25);
    box(ctx, x, y + 1, 5, 2, "#f6ae76");
    box(ctx, x + 8, y + 7, 4, 2, "#ffdd9a");
    box(ctx, x + 7, y + 3, 1, 1, "#d8f5dd");
    slab(scene, u + .024, v + .018, .74, .53, 31, 2, palette.metal);
  }

  function lookFor({ id, avatar }) {
    let seed = 2166136261;
    for (const char of id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
    // Roster order and visibility do not affect an existing character's appearance.
    const variant = avatars.includes(avatar) ? avatar : avatars[(seed >>> 0) % avatars.length];
    const complexion = outfits[(seed >>> 8) % outfits.length];
    const haircut = outfits[(seed >>> 16) % outfits.length];
    const clothes = outfits[avatars.indexOf(variant)];
    return {
      variant,
      outfit: { ...clothes, skin: complexion.skin, shade: complexion.shade, hair: haircut.hair, hairLight: haircut.hairLight },
    };
  }

  const ink = "#20182b";
  const bossColors = { hair: "#312134", hairLight: "#634055", skin: "#f3ae70", shade: "#ce7855", dark: "#713d43" };

  function facialHair(pixel, variant, { hair, hairLight, skin, shade }) {
    if (variant === "beard") {
      pixel(-10, 20, 4, 7, hair);
      pixel(9, 20, 3, 6, hair);
      pixel(-9, 24, 20, 5, ink);
      pixel(-7, 28, 16, 3, ink);
      pixel(-5, 31, 12, 1, ink);
      pixel(-8, 23, 18, 5, hair);
      pixel(-6, 27, 14, 3, hair);
      pixel(-4, 29, 10, 2, hair);
      pixel(-4, 21, 11, 2, hair);
      pixel(-6, 23, 2, 3, hairLight);
      pixel(-2, 24, 7, 2, shade);
      pixel(-1, 24, 5, 1, "#fff2d5");
      pixel(3, 28, 2, 2, hairLight);
    } else if (variant === "cap") {
      for (const [x, y] of [[-7, 22], [-7, 24], [-5, 25], [-3, 26], [1, 26], [6, 25], [8, 23]]) {
        pixel(x, y, 1, 1, hair);
      }
      pixel(-6, 26, 3, 2, hair);
      pixel(-4, 27, 10, 2, hair);
      pixel(-1, 26, 5, 1, hair);
      pixel(6, 26, 3, 2, hair);
    } else if (variant === "curly") {
      pixel(-4, 21, 11, 3, hair);
      pixel(-6, 22, 4, 3, hair);
      pixel(6, 22, 4, 3, hair);
      pixel(1, 21, 2, 1, skin);
      pixel(-6, 22, 2, 1, hairLight);
      pixel(7, 22, 2, 1, hairLight);
      pixel(-1, 24, 6, 1, "#743f46");
    }
  }

  function hairstyle(pixel, variant, outfit) {
    const { hair, hairLight, skin, shade, top, dark, trim } = outfit;
    if (variant === "fade") {
      pixel(-12, 6, 24, 4, hair);
      pixel(-9, 5, 19, 1, hairLight);
      pixel(-10, 9, 20, 3, skin);
      for (const side of [-12, 10]) {
        pixel(side, 9, 2, 5, shade);
        pixel(side, 9, 2, 2, hairLight);
        pixel(side, 12, 1, 1, hair);
      }
      pixel(-11, 6, 3, 1, "#efe2d1");
      pixel(-12, 20, 2, 2, "#9ee9ff");
    } else if (variant === "beard") {
      pixel(-8, 1, 9, 3, ink);
      pixel(-5, 0, 12, 4, ink);
      pixel(-4, 1, 9, 3, hair);
      pixel(-2, 2, 7, 1, hairLight);
      pixel(7, 8, 5, 3, hair);
      pixel(-10, 12, 2, 9, hair);
    } else if (variant === "cap") {
      pixel(-14, 6, 27, 5, ink);
      pixel(-12, 4, 22, 5, dark);
      pixel(-8, 2, 16, 4, top);
      pixel(-3, 8, 19, 4, ink);
      pixel(-2, 8, 16, 2, top);
      pixel(2, 4, 3, 3, trim);
      pixel(-12, 10, 3, 5, hair);
      pixel(-10, 12, 2, 4, hairLight);
    } else if (variant === "curly") {
      for (const [dx, dy] of [[-15, 7], [-14, 2], [-9, 0], [-4, -2], [2, -1], [7, 1], [9, 6],
        [-11, 6], [-5, 4], [1, 6]]) {
        pixel(dx, dy, 7, 7, ink);
        pixel(dx + 1, dy + 1, 5, 5, hair);
        pixel(dx + 2, dy + 1, 3, 1, hairLight);
      }
    } else if (variant === "braids") {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const x = side * (12 + i % 2) - 2;
          const y = 9 + i * 4;
          pixel(x, y, 5, 6, ink);
          pixel(x + 1, y, 3, 5, hair);
          pixel(x + 1, y + 1, 2, 2, hairLight);
        }
        pixel(side * 12 - 2, 28, 5, 2, trim);
        pixel(side * 12 - 1, 30, 3, 2, hair);
      }
      for (const x of [-7, -3, 1, 5]) pixel(x, 4, 2, 5, hairLight);
    } else if (variant === "bob") {
      pixel(-13, 8, 6, 8, hair);
      pixel(-15, 12, 5, 12, hair);
      pixel(10, 8, 4, 16, hair);
      pixel(-13, 11, 2, 10, hairLight);
      pixel(-10, 8, 11, 2, hair);
      pixel(-10, 10, 6, 2, hair);
      pixel(-12, 10, 4, 2, trim);
      pixel(-12, 13, 3, 1, trim);
      pixel(-3, 23, 8, 2, "#ad4861");
    } else if (variant === "bun") {
      pixel(-13, -2, 11, 9, ink);
      pixel(-15, 0, 15, 5, ink);
      pixel(-12, -1, 9, 7, hair);
      pixel(-14, 1, 13, 3, hair);
      pixel(-11, 0, 6, 1, hairLight);
      pixel(-13, 6, 8, 2, top);
      pixel(-11, 10, 2, 7, hair);
      pixel(-12, 20, 2, 3, "#ffda73");
    } else if (variant === "punk") {
      pixel(-12, 7, 24, 4, shade);
      pixel(-10, 9, 20, 3, skin);
      for (const [x, y] of [[-9, 2], [-5, -1], [0, -2], [5, 0], [9, 4]]) {
        pixel(x, y, 5, 8, ink);
        pixel(x + 1, y + 1, 3, 7, "#bd4385");
        pixel(x + 1, y + 1, 2, 3, "#ff86c7");
      }
      pixel(-8, 7, 16, 2, "#bd4385");
      pixel(-13, 18, 2, 2, trim);
      pixel(-12, 21, 2, 3, "#ffcd64");
      pixel(-9, 10, 3, 1, hair);
    }
  }

  // Integer sprite coordinates keep the outlines and pupils continuous at any zoom.
  function face(ctx, x, y, look, boss, sleeping = false) {
    const { variant, outfit } = look;
    const { hair, hairLight, skin, shade } = boss ? bossColors : outfit;
    const pixel = (dx, dy, w, h, color) => box(ctx, x + dx, y + dy, w, h, color);
    if (!boss && variant === "bob") {
      pixel(-16, 11, 31, 15, ink);
      pixel(-14, 8, 28, 19, ink);
      pixel(-14, 13, 27, 13, hair);
    }
    // Rounded jaw, ears and a lit cheek on the right.
    pixel(-9, 3, 18, 26, ink);
    pixel(-12, 6, 24, 20, ink);
    pixel(-14, 14, 28, 7, ink);
    pixel(-6, 26, 13, 4, ink);
    pixel(-13, 15, 26, 5, shade);
    pixel(-10, 8, 21, 16, shade);
    pixel(-8, 19, 17, 8, shade);
    pixel(-5, 24, 11, 4, shade);
    pixel(-8, 8, 18, 16, skin);
    pixel(-6, 21, 14, 5, skin);
    pixel(-3, 25, 9, 2, skin);
    pixel(-11, 16, 2, 3, skin);
    pixel(2, 19, 2, 2, shade);
    pixel(-2, 23, 7, 1, "#743f46");
    pixel(5, 22, 1, 1, "#743f46");
    if (boss) {
      pixel(-11, 13, 23, 3, ink);
      for (const left of [-9, 2]) {
        pixel(left, 14, 9, 5, "#131328");
        pixel(left + 1, 19, 7, 1, ink);
        pixel(left + 1, 14, 6, 1, "#646489");
        pixel(left + 2, 15, 2, 2, "#aacbe2");
        pixel(left + 1, 17, 1, 1, "#aacbe2");
      }
      pixel(-6, 25, 2, 2, "#ad6049");
      pixel(-4, 27, 10, 1, "#ad6049");
      pixel(7, 24, 2, 2, "#ad6049");
      pixel(0, 23, 5, 1, "#fff2d5");
    } else {
      const thickBrows = ["fade", "beard", "cap", "curly"].includes(variant);
      for (const left of [-7, 4]) {
        pixel(left, 12, thickBrows ? 6 : 5, thickBrows ? 2 : 1, hair);
        if (sleeping) {
          pixel(left, 17, 5, 1, ink);
          pixel(left + 1, 18, 3, 1, ink);
        } else {
          pixel(left, 15, 5, 4, "#fff7e3");
          pixel(left + 1, 14, 4, 5, ink);
          pixel(left + 2, 15, 1, 1, "#fff8ef");
        }
        pixel(left, 20, 4, 1, shade);
      }
      facialHair(pixel, variant, outfit);
      if (variant === "bun") {
        for (const left of [-9, 2]) {
          pixel(left, 13, 9, 1, "#54344d");
          pixel(left, 14, 1, 5, "#54344d");
          pixel(left + 8, 14, 1, 5, "#54344d");
          pixel(left + 1, 19, 7, 1, "#54344d");
        }
        pixel(0, 15, 2, 1, "#54344d");
      }
    }

    // Each haircut has a distinct outline as well as its own palette.
    pixel(-13, 6, 26, 6, ink);
    pixel(-11, 3, 22, 6, ink);
    pixel(-8, 1, 16, 4, ink);
    pixel(-12, 7, 24, 3, hair);
    pixel(-10, 4, 20, 5, hair);
    pixel(-7, 2, 14, 3, hair);
    pixel(-12, 9, 3, 6, hair);
    pixel(-8, 5, 8, 2, hairLight);
    pixel(1, 5, 3, 1, hairLight);
    if (boss) {
      pixel(-11, 1, 10, 5, ink);
      pixel(-6, 0, 11, 5, ink);
      pixel(-9, 2, 14, 5, hair);
      pixel(-7, 2, 11, 1, hairLight);
      pixel(-10, 4, 4, 1, hairLight);
      pixel(7, 10, 5, 2, hair);
    } else {
      hairstyle(pixel, variant, outfit);
    }
  }

  function portrait(canvas, look, boss) {
    canvas.width = 36;
    canvas.height = 36;
    const ctx = canvas.getContext("2d");
    box(ctx, 0, 0, 36, 36, boss ? "#a36649" : look.outfit.dark);
    box(ctx, 5, 30, 26, 7, ink);
    box(ctx, 7, 31, 22, 5, boss ? bossColors.skin : look.outfit.top);
    if (!boss) {
      const pixel = (x, y, w, h, color) => box(ctx, x + 18, y + 53, w, h, color);
      uniform(pixel, look.variant, look.outfit);
    }
    face(ctx, 18, 2, look, boss);
  }

  function uniform(pixel, variant, { dark, trim, top }) {
    if (variant === "beard") {
      for (let x = -6; x <= 6; x += 4) pixel(x, -21, 1, 9, dark);
      for (const y of [-19, -15]) pixel(-7, y, 15, 1, dark);
      pixel(0, -20, 2, 9, trim);
    } else if (variant === "fade") {
      for (const x of [-10, 6]) pixel(x, -21, 5, 2, trim);
      pixel(-3, -22, 7, 2, trim);
      pixel(-1, -18, 4, 1, trim);
      pixel(1, -17, 2, 4, trim);
    } else if (variant === "cap") {
      pixel(-8, -22, 16, 2, top);
      pixel(-4, -21, 1, 5, trim);
      pixel(4, -21, 1, 5, trim);
      pixel(-4, -15, 9, 3, dark);
    } else if (variant === "curly") {
      for (const x of [-11, 7]) pixel(x, -21, 4, 7, trim);
      pixel(-3, -22, 7, 2, trim);
      pixel(0, -20, 2, 7, dark);
      pixel(-3, -19, 8, 2, "#713b53");
    } else if (variant === "braids") {
      pixel(-7, -22, 15, 8, trim);
      for (const x of [-6, 4]) {
        pixel(x, -22, 3, 7, top);
        pixel(x, -18, 2, 2, "#ffdf72");
      }
      pixel(-6, -16, 13, 5, top);
      pixel(-2, -15, 5, 3, dark);
    } else if (variant === "bob") {
      for (const y of [-20, -16, -12]) pixel(-7, y, 15, 2, trim);
    } else if (variant === "bun") {
      pixel(-4, -22, 9, 8, trim);
      for (const x of [-7, 4]) pixel(x, -21, 4, 8, dark);
      pixel(0, -18, 2, 2, "#e4a741");
    } else if (variant === "punk") {
      pixel(-3, -21, 7, 10, dark);
      for (const x of [-11, 8]) pixel(x, -21, 4, 2, trim);
      for (let i = 0; i < 5; i++) pixel(i - 2, -13 - i * 2, 1, 2, "#ffa2cd");
    }
  }

  function torso(pixel, outfit, boss, variant) {
    if (!boss) {
      pixel(-10, -24, 20, 15, ink);
      pixel(-12, -21, 24, 9, ink);
      pixel(-11, -21, 22, 7, outfit.dark);
      pixel(-8, -23, 16, 13, outfit.dark);
      pixel(-6, -22, 13, 10, outfit.top);
      uniform(pixel, variant, outfit);
      pixel(-10, -15, 4, 5, ink);
      pixel(-10, -14, 3, 3, outfit.shade);
      pixel(7, -15, 4, 5, ink);
      pixel(8, -14, 3, 3, outfit.skin);
      return;
    }
    const { skin, shade, dark } = bossColors;
    pixel(-9, -38, 18, 24, ink);
    pixel(-14, -35, 28, 13, ink);
    pixel(-10, -34, 20, 16, ink);
    pixel(-9, -34, 18, 16, shade);
    pixel(-7, -37, 14, 8, shade);
    pixel(-8, -29, 16, 13, skin);
    for (const side of [-1, 1]) {
      const muscle = (left, y, w, h, color) => pixel(side === 1 ? left : -left - w, y, w, h, color);
      muscle(11, -33, 6, 15, ink);
      muscle(13, -30, 6, 10, ink);
      muscle(12, -21, 5, 7, ink);
      muscle(9, -34, 5, 12, shade);
      muscle(12, -32, 4, 12, skin);
      muscle(15, -29, 3, 8, shade);
      muscle(11, -33, 4, 3, skin);
      muscle(12, -32, 3, 1, "#ffce95");
      muscle(11, -26, 3, 2, dark);
      muscle(13, -20, 3, 5, skin);
      muscle(1, -33, 9, 7, skin);
      muscle(2, -32, 6, 1, "#ffd398");
      muscle(2, -26, 8, 2, dark);
      muscle(7, -28, 2, 1, "#b6604b");
      muscle(7, -24, 2, 5, shade);
      for (const y of [-23, -20, -17]) muscle(2, y, 4, 1, shade);
    }
    pixel(0, -31, 1, 14, shade);
    pixel(-9, -16, 18, 3, ink);
    pixel(-2, -16, 5, 2, "#f9d67c");
  }

  function drink(pixel, action, phase, boss) {
    const lift = Math.round(Math.max(0, Math.sin(phase / 600)) * (boss ? 18 : 10));
    const x = (boss ? 14 : 8) - Math.round(lift * .52);
    const y = (boss ? -18 : -13) - lift;
    const beer = action === "beer";
    pixel(x, y, 10, 10, ink);
    pixel(x + 1, y + 1, 8, 8, beer ? "#f4a833" : "#fff1d9");
    pixel(x + 10, y + 2, 3, 6, "#ffe8bc");
    pixel(x + 9, y + 3, 2, 4, ink);
    if (beer) {
      pixel(x, y - 1, 10, 4, "#fff6dc");
      pixel(x + 1, y - 3, 4, 3, "#fff6dc");
      pixel(x + 2, y + 3, 1, 5, "#ffe9ac");
    } else {
      pixel(x + 2, y + 1, 6, 2, "#794754");
      pixel(x + 3 + Math.round(Math.sin(phase / 200)), y - 6, 1, 4, "#f7d8bd");
    }
  }

  function hands(pixel, actor, time, phase) {
    const { action, session, outfit } = actor;
    const boss = session.coordinator;
    const skin = boss ? bossColors.skin : outfit.skin;
    const grip = boss ? -23 : -16;
    const tapping = Math.floor(phase / 230) % 2;
    if (action === "console") {
      const y = grip + tapping;
      pixel(-9, y, 19, 7, ink);
      for (const x of [-9, 5]) {
        pixel(x, y + 3, 5, 7, "#e6deef");
        pixel(x, y, 5, 5, "#f7f3fd");
        pixel(x < 0 ? x - 3 : x + 4, y + 4, 4, 5, skin);
      }
      pixel(-7, y + 1, 1, 3, ink);
      pixel(-8, y + 2, 3, 1, ink);
      pixel(6, y + 2, 2, 2, tapping ? "#f95e96" : "#648bea");
      pixel(-2, y + 1, 5, 1, "#7bbaff");
    } else if (action === "sleep") {
      for (let j = 0; j < 2; j++) {
        const rise = (phase / 135 + j * 8) % 16;
        const x = 14 + Math.floor(rise / 3);
        const y = -41 - Math.round(rise);
        pixel(x, y, 5, 1, "#fce5ff");
        pixel(x + 3, y + 1, 1, 1, "#fce5ff");
        pixel(x + 2, y + 2, 1, 1, "#fce5ff");
        pixel(x + 1, y + 3, 1, 1, "#fce5ff");
        pixel(x, y + 4, 5, 1, "#fce5ff");
      }
    } else if (action === "beer" || action === "coffee" || (action === "work" && phase % 7800 < 2400)) {
      drink(pixel, action, phase, boss);
    } else if (action === "pool") {
      const push = Math.round(Math.sin(time / 330) * 4);
      for (let i = -15; i < 11; i++) pixel(2 * i + push, grip + i, 3, 2, "#fbd187");
      pixel(push - 3, grip - 2, 6, 4, skin);
    } else if (action === "bowling") {
      const windup = time % 4600;
      const x = 8 + Math.round(Math.sin(windup / 270) * 5);
      if (windup > 2800) {
        pixel(x - 1, grip - 1, 12, 10, ink);
        pixel(x, grip - 2, 10, 12, "#6d5bba");
        pixel(x + 2, grip, 2, 2, "#c2b6ff");
        pixel(x, grip + 8, 6, 3, skin);
      } else if (windup < 820) pixel(9, grip - 6, 6, 11, skin);
    } else if (action === "blackjack") {
      for (const x of [-5, 1]) {
        pixel(x, grip + tapping, 5, 8, "#fff7da");
        pixel(x + 1, grip + tapping + 2, 2, 3, x < 0 ? "#cb4952" : ink);
      }
    } else if (action === "tv") {
      pixel(8, grip, 4, 9, ink);
      pixel(9, grip + 1, 2, 2, "#e07879");
      pixel(8, grip + 7, 4, 4, skin);
    } else if (["work", "pinball", "roulette", "slots"].includes(action)) {
      pixel(-8, grip + 3 * tapping, 6, 4, skin);
      pixel(4, grip + 3 * (1 - tapping), 6, 4, skin);
      if (action === "work") {
        pixel(-8, grip + 4, 19, 3, "#35294a");
        pixel(-6, grip + 5, 14, 1, tapping ? "#70eadf" : "#c495ff");
      }
    }
  }

  function character(scene, actor, time) {
    const { ctx } = scene;
    const { session, place, outfit, selected, action, index } = actor;
    const boss = session.coordinator;
    const moving = action === "walk";
    const phase = time + index * 874;
    const frame = Math.floor(phase / 156) % 2;
    const [x, ground] = scene.at(place.u, place.v);
    const sleeping = action === "sleep";
    const seated = !moving && place.goal.seat;
    const breath = Math.round(Math.sin(phase / (sleeping ? 620 : 430)));
    const y = ground - (moving ? frame * 2 : breath) - (seated ? 4 : 0);
    const pixel = (dx, dy, w, h, color) => box(ctx, x + dx, y + dy, w, h, color);
    floor(scene, place.u - .32, place.v - .32, .64, .64, selected ? "#ffe0a0" : "#45304d77", selected ? "#9e6958" : null);
    if (session.pendingTasks >= 3) {
      for (const side of [-1, 1]) {
        const edge = side * (boss ? 21 : 15);
        const height = frame === (side === 1 ? 1 : 0) ? 24 : 17;
        pixel(edge - 4, -19, 9, 14, "#e24d37");
        pixel(edge - 2, -height - 4, 5, height, "#ff823e");
        pixel(edge - 1, -15, 3, 10, "#ffdf74");
        pixel(edge + 2, -height - 9, 2, 3, "#ffbf49");
      }
    }
    const leg = boss ? 16 : 11;
    for (const side of [-1, 1]) {
      const stride = moving ? Math.round(3 * Math.sin(phase / 99)) * side : 0;
      const dx = (side < 0 ? -8 : 1) + stride;
      const dy = seated ? -3 : -Math.max(0, stride);
      pixel(dx, -leg, 8, leg + dy, ink);
      pixel(dx + 1, -leg, 6, leg - 5 + dy, "#494363");
      pixel(dx + 2, -leg + 1, 2, leg - 7 + dy, "#696289");
      pixel(dx, dy - 4, 9, 4, ink);
      pixel(dx + 1, dy - 3, 7, 2, "#f6e0c4");
    }
    torso(pixel, outfit, boss, actor.variant);
    if (moving) {
      const side = frame ? -1 : 1;
      pixel(side * (boss ? 14 : 10) - 2, boss ? -24 : -17, 5, 6, boss ? bossColors.skin : outfit.skin);
    }
    const headY = y - (boss ? 65 : 51) + (sleeping ? 3 : 0);
    const blink = sleeping || phase % 4300 < 120;
    face(ctx, x + (sleeping ? -3 : 0), headY, actor, boss, blink);
    hands(pixel, actor, time, phase);
  }

  function appearances(sessions) {
    return new Map(sessions.map(session => [session.id, lookFor(session)]));
  }

  function render(canvas, sessions, selectedId, tick, animate = true, looks = appearances(sessions), closed = false) {
    const width = (ROOM_WIDTH + BASE_DEPTH) * TILE_X + 48;
    const height = (ROOM_WIDTH + BASE_DEPTH) * TILE_Y + 126;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (!backdrop) {
      backdrop = document.createElement("canvas");
      backdrop.width = width;
      backdrop.height = height;
      buildRoom(makeScene(backdrop.getContext("2d"), BASE_DEPTH), BASE_DEPTH);
    }
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(backdrop, 0, 0);
    const scene = makeScene(ctx, BASE_DEPTH);
    const entities = [];
    const targets = [];
    const draw = (order, paint) => entities.push({ order, paint });
    const now = animate ? performance.now() : 1600;
    const { residents, seats } = OfficeLife.update(sessions, now, animate, closed);
    GameRoom.render(scene, draw, closed || !animate ? 0 : now);
    roomDividers(scene, draw);
    livingRoom(scene, draw, now);
    kitchen(scene, draw);
    OfficeLife.desks.forEach((desk, index) => {
      const { u, v } = desk;
      draw(u + v + 1.55, () => GamingDesks.render(scene, u, v, index, seats.has(desk), closed || !animate ? 0 : now));
    });
    for (const resident of residents) {
      const { session, place, action } = resident;
      const look = looks.get(session.id);
      const selected = session.id === selectedId;
      draw(place.u + place.v + .13, () => character(scene, { ...resident, ...look, selected }, now));
      const [px, py] = scene.at(place.u, place.v);
      const spriteHeight = session.coordinator ? 73 : 59;
      const halfWidth = session.coordinator ? 20 : 15;
      targets.push({
        id: session.id, look, activity: action === "walk" ? "Caminando" : place.goal.label,
        name: session.parentId ? session.name.replace(/^Revisar /i, "").replace(/ \(solo lectura\)$/i, "") : session.name,
        x: px - halfWidth, y: py - spriteHeight,
        width: halfWidth * 2, height: spriteHeight + 2, labelX: px, labelY: py - spriteHeight,
      });
    }
    entities.sort((a, b) => a.order - b.order);
    for (const { paint } of entities) paint();
    if (closed) nightLights(scene);
    return targets.sort((a, b) => a.y - b.y);
  }

  return { render, portrait, appearances };
})();
