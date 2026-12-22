(() => {
  // Website/experience/language.js
  var phrase = (zh, en2) => document.documentElement.lang === "en" ? en2 : zh;

  // Website/experience/motion.js
  function notePath(progress, from, to) {
    const u = Math.max(0, Math.min(1, (progress - 0.205) / 0.69));
    const k = u * u * (3 - 2 * u);
    const interpolate = (a, b) => a + (b - a) * k;
    return { px: interpolate(from.x, Math.round(to.x)), py: interpolate(from.y, Math.round(to.y)), ratio: interpolate(from.scale, to.scale) / to.scale };
  }
  function desktopMotion({ stage: stage2, desk: desk2, panel: panel2, placement: placement2, win: win2, ring: ring2, heroOffset, change, film }) {
    const el = (s) => stage2.querySelector(s);
    const machine = el(".machine"), wall = el(".wall16"), paper2 = el("#sheet"), board2 = el("#board");
    const bar = el("#desk .bar"), rail = el("#desk .paper-rail"), movie2 = el("#movie");
    const nav = el("#switch"), caption = el(".narration"), scenes = el(".scenes");
    const front = [el("#top"), el("#intro"), el("#chapters")];
    const status = [bar, rail, el("#desk .quick-panel"), el("#desk #tray-menu"), el("#desk #widget"), el("#desk .reopen"), el("#desk .rail-motion")].filter(Boolean);
    const smooth = (t) => t * t * (3 - 2 * t);
    const ramp2 = (v, l, r) => smooth(Math.max(0, Math.min(1, (v - l) / (r - l))));
    const reduced3 = matchMedia("(prefers-reduced-motion:reduce)");
    const native = CSS.supports("animation-timeline:view()") && CSS.supports("animation-range:contain 20% contain 80%");
    const set = (node, key, value) => {
      if (node.style[key] !== String(value)) node.style[key] = value;
    };
    const prop = (k, v) => stage2.style.setProperty("--" + k, String(v));
    const pixels = (k, v) => prop(k, v + "px");
    let g, atDesk, prev = -1, filmPending = false, resetFrame = 0, source;
    function measure(framed2) {
      const h = stage2.clientHeight, w = stage2.clientWidth;
      const width = el("#top").offsetWidth;
      const windows = win2(), macImage = framed2 && !windows;
      stage2.classList.toggle("native-path", native);
      stage2.classList.toggle("framed", framed2);
      stage2.classList.toggle("mac16", macImage);
      stage2.classList.toggle("slim", framed2 && windows);
      stage2.classList.add("measuring");
      const note = parseFloat(getComputedStyle(paper2).height);
      stage2.classList.remove("measuring");
      const upper = Math.min(80, Math.max(56, h * 0.085));
      const lower = Math.min(74, Math.max(50, h * 0.078));
      const usable = h - upper - lower;
      const aspect = macImage ? 3472 / 2266 : windows ? 1.68 : 1.6;
      const deck = macImage ? 225 / 3472 : 0.031;
      const border = macImage ? 0 : 21;
      const maxWidth = Math.min(w * (macImage ? 0.786 : 0.84), (usable - border) / (1 / aspect + deck + (macImage ? 46 / 3472 : 0)));
      const caseRim = (w - maxWidth) * 0.5;
      const dw = framed2 ? maxWidth : w - 2 * Math.max(14, Math.min(42, w * 0.024));
      const dh = framed2 ? dw / aspect : usable;
      const rim = (w - dw) * 0.5;
      const top = framed2 ? upper + (usable - dh - deck * dw - border - (macImage ? 46 * dw / 3472 : 0)) * 0.5 + (macImage ? 46 * dw / 3472 : 10) : upper;
      const scale = Math.max(0.62, Math.min(1, dw / 1490, dh / 830, (dh - 62) / 468));
      const heroWidth = Math.min(width * 0.549, 690);
      const start = w * 0.5 + width * 0.222;
      const sy = Math.max(130, (h - note - 60) * 0.491 + 12);
      const from = Math.min(1, note / 468, (heroWidth - (windows ? 68 : 6)) / 480);
      g = { w, h, windows, dw, dh, top, rim, scale, upper, start, sy, from, note, heroWidth };
      for (const [k, v] of Object.entries({ rim, "control-inset": caseRim - rim, boardTop: top, boardBottom: h - top - dh, topTools: upper, bottomTools: lower, caseH: dw * deck, rowH: Math.floor((dh - 112) / 13), paperW: 480 * scale, paperH: 468 * scale, heroW: 480 * from, heroH: 468 * from, screenW: dw, screenH: dh })) pixels(k, v);
      prop("ratio", scale);
      prop("hero-scale", from);
      prev = -1;
      atDesk = void 0;
      source = void 0;
    }
    function suppressSnap() {
      stage2.classList.add("placing");
      cancelAnimationFrame(resetFrame);
      resetFrame = requestAnimationFrame(() => {
        resetFrame = requestAnimationFrame(() => stage2.classList.remove("placing"));
      });
    }
    function switchLayout(next) {
      const { dw, dh, top, w, start, sy, upper, note, heroWidth } = g;
      if (atDesk === next) return;
      if (next && atDesk === false && !panel2.inert) {
        const bounds = panel2.getBoundingClientRect(), viewport = stage2.getBoundingClientRect();
        source = { x: bounds.left - viewport.left - g.rim, y: bounds.top - viewport.top - g.top, scale: bounds.width / 480 };
      }
      if (!next && atDesk) ring2.stopPreview();
      atDesk = next;
      suppressSnap();
      stage2.classList.toggle("on-board", next);
      for (const [key, n] of Object.entries({ displayH: next ? dh : note + 60, center: next ? w * 0.5 : start, deskY: next ? top : sy, deskW: next ? dw : heroWidth, switchX: next ? w * 0.5 : start, switchY: next ? upper * 0.5 - 21 : sy - 65 })) pixels(key, n);
      change(next);
      if (next) ring2.resize();
      placement2.refresh();
      if (!next) {
        const { x: x2, y: y2 } = heroOffset();
        panel2.style.transform = "translate3d(" + x2 + "px," + y2 + "px,0)";
      }
    }
    function draw(t) {
      if (t === prev) return;
      prev = t;
      const { windows, start, sy, from, rim, top, scale } = g;
      const first = 1 - ramp2(t, 0.02, 0.34), second = ramp2(t, 0.64, 0.95);
      const ui = 1 - ramp2(t, 0.015, 0.18) + ramp2(t, 0.53, 0.86);
      const next = t >= 0.19;
      const moving = t > 0 && t < 0.93;
      if (!moving && stage2.classList.contains("travelling")) suppressSnap();
      stage2.classList.toggle("travelling", moving);
      if (film.active && t > 0) {
        if (t < 0.19) {
          film.hold();
          filmPending = true;
          const a = ramp2(t, 0, 0.17);
          set(movie2, "opacity", 1 - a);
          set(panel2, "opacity", a);
        } else {
          film.finish();
          filmPending = false;
          movie2.style.removeProperty("opacity");
          panel2.style.removeProperty("opacity");
        }
      } else if (filmPending) {
        filmPending = false;
        movie2.style.removeProperty("opacity");
        panel2.style.removeProperty("opacity");
        if (film.active) film.resume();
      }
      placement2.travelling(next && moving && !panel2.inert);
      switchLayout(next);
      if (next && moving && !panel2.inert) {
        const pos = placement2.current(), origin2 = heroOffset();
        const a = start - 240 * from + origin2.x - rim, b = sy + (windows ? 0 : 60) + origin2.y - top;
        const { px, py, ratio } = notePath(t, source ?? { x: a, y: b, scale: from }, { ...pos, scale });
        panel2.style.transform = "translate3d(" + px + "px," + py + "px,0) scale(" + ratio + ")";
      }
      const appear = ramp2(t, 0.15, 0.77);
      if (!native || reduced3.matches) {
        set(machine, "opacity", appear);
        set(wall, "opacity", appear);
      }
      set(board2, "opacity", second);
      for (const node of front) {
        set(node, "opacity", first);
        if (node.inert !== first < 0.45) node.inert = first < 0.45;
      }
      set(nav, "opacity", ui);
      set(caption, "opacity", ui);
      for (const node of status) set(node, "opacity", ui);
      set(el(".world"), "opacity", 1 - 0.93 * appear);
      set(scenes, "transform", "translate3d(" + -18 * (1 - second) + "px,0,0)");
      set(el(".board-head"), "transform", "translate3d(0," + 10 * (1 - second) + "px,0)");
      set(el(".board-tools"), "transform", "translate3d(0," + 10 * (1 - second) + "px,0)");
      const tip = String(ui);
      if (panel2.style.getPropertyValue("--tip-visible") !== tip) panel2.style.setProperty("--tip-visible", tip);
      if (board2.inert !== second < 0.68) board2.inert = second < 0.68;
      if (nav.inert !== ui < 0.7) nav.inert = ui < 0.7;
    }
    function clear() {
      if (filmPending) {
        film.finish();
        filmPending = false;
      }
      for (const node of [...front, ...status, machine, wall, movie2, nav, caption, board2, el(".world"), panel2]) node.style.removeProperty("opacity");
      for (const node of [scenes, el(".board-head"), el(".board-tools")]) node.style.removeProperty("transform");
      stage2.classList.remove("travelling", "mac16", "slim", "native-path");
      placement2.travelling(false);
      panel2.style.removeProperty("--tip-visible");
      nav.inert = false;
      prev = -1;
      atDesk = void 0;
    }
    return { measure, draw, clear };
  }

  // Website/experience/placement.js
  function createPlacement(desk2, panel2, win2, mode, app2) {
    const stage2 = desk2.closest("#stage"), menu = stage2.querySelector(".scenes");
    const bar = desk2.querySelector(".bar"), tray2 = desk2.querySelector("#tray");
    let free = false, oldPin = false, nearTray = false, point, drag2, anchor, edgeOn = true;
    let position = { x: 0, y: 0 }, moving = false;
    function commitPosition() {
      panel2.style.transform = "translate3d(" + Math.round(position.x) + "px," + Math.round(position.y) + "px,0)";
    }
    function travelling(value) {
      if (moving && !value && full()) commitPosition();
      moving = value;
    }
    const full = () => stage2.classList.contains("on-board") && innerWidth > 780;
    const limit = (x2, a, b) => Math.min(Math.max(a, x2), Math.max(a, b));
    function dimensions() {
      const windows = win2(), width = desk2.clientWidth, height = desk2.clientHeight;
      const top = windows ? 0 : bar.offsetHeight, bottom = windows ? height - bar.offsetHeight : height;
      const w = panel2.offsetWidth, h = panel2.offsetHeight, ratio = w / 480;
      return { width, height, top, bottom, w, h, ratio };
    }
    function setFloating(value) {
      if (value === free) return;
      free = value;
      const pin = app2("#pin-button");
      if (value) oldPin = pin?.getAttribute("aria-pressed") === "true";
      if (pin && pin.getAttribute("aria-pressed") === "true" !== (value || oldPin)) pin.click();
      panel2.classList.toggle("floating", free);
      mode(free);
    }
    function constrain({ x: x2, y: y2 }, d, pad = 0) {
      return { x: limit(x2, pad, d.width - d.w - pad), y: limit(y2, d.top + pad, d.bottom - d.h - pad) };
    }
    function dock(a, d) {
      const { width, w, h, bottom, ratio, top } = d;
      if (!win2()) {
        const rect = tray2.getBoundingClientRect();
        const bounds = desk2.getBoundingClientRect();
        const cx = (rect.left + rect.width / 2 - bounds.left) * width / bounds.width;
        const x2 = limit(cx - w / 2, 8, width - w - 8);
        panel2.style.setProperty("--tip", limit(cx - x2, 32, w - 32) + "px");
        return { x: x2, y: top + 9 };
      }
      if (nearTray || !edgeOn) return { x: width - w - (nearTray ? 14 : 24) * ratio, y: nearTray ? bottom - h - 12 * ratio : (bottom - h) / 2 };
      const gap = Math.round(20 * ratio);
      const side = a?.side || "\u53F3";
      return constrain({
        x: side === "\u4E0A" ? a.x - w / 2 : side === "\u5DE6" ? gap : width - gap - w,
        y: side === "\u4E0A" ? gap : (a?.y ?? bottom / 2) - h / 2
      }, d);
    }
    function adjustMenu(x2, w, d) {
      const edge2 = menu.offsetWidth + 42;
      const left = x2 < edge2, right = x2 + w > d.width - edge2;
      if (!left || !right) menu.classList.toggle("across", left);
    }
    function place(p, d, tracking = false) {
      position = constrain(p, d, free ? 7 : 0);
      let { x: x2, y: y2 } = position;
      x2 = Math.round(x2);
      y2 = Math.round(y2);
      panel2.style.setProperty("--px", x2 + "px");
      panel2.style.setProperty("--py", y2 + "px");
      if (!moving) commitPosition();
      panel2.classList.toggle("tracking", tracking);
      if (!tracking && !drag2) adjustMenu(x2, d.w, d);
    }
    function refresh() {
      if (!full()) {
        panel2.style.removeProperty("transform");
        panel2.classList.remove("tracking");
        menu.classList.remove("across");
        return;
      }
      const d = dimensions();
      place(free && point ? point : dock(anchor, d), d);
      if (free) point = position;
    }
    function follow(a, held, target, t = 0) {
      anchor = a;
      if (!full() || !win2() || free || !edgeOn) return;
      if (!held) {
        refresh();
        return;
      }
      nearTray = false;
      const d = dimensions();
      const start2 = dock(a, d), horizontal = a.side === "\u4E0A";
      const p = constrain({
        x: horizontal ? held.x - d.w / 2 : start2.x + held.x - a.x,
        y: horizontal ? start2.y + held.y - a.y : held.y - d.h / 2
      }, d);
      if (target) {
        const end2 = dock(target, d);
        p.x += (end2.x - p.x) * t;
        p.y += (end2.y - p.y) * t;
      }
      place(p, d, true);
    }
    function start(x2, y2) {
      if (!full()) return;
      drag2 = { x: x2, y: y2, from: position };
      panel2.classList.add("dragging");
    }
    function move2(x2, y2) {
      if (!drag2 || !full()) return;
      const dx = x2 - drag2.x, dy = y2 - drag2.y, d = dimensions();
      if (win2() || dy >= 112 * d.ratio || Math.abs(dx) >= 150 * d.ratio) setFloating(true);
      place({ x: drag2.from.x + dx, y: drag2.from.y + (free ? dy : Math.max(0, dy)) }, d, true);
      if (free) point = position;
    }
    function end() {
      if (!drag2) return;
      drag2 = null;
      panel2.classList.remove("dragging");
      refresh();
    }
    function toggle2() {
      nearTray = false;
      if (free) {
        setFloating(false);
        point = null;
      } else {
        const d = dimensions();
        point = { x: position.x, y: position.y + (win2() ? 0 : 132 * d.ratio) };
        setFloating(true);
      }
      refresh();
    }
    function strip() {
      if (!full()) return [0, Math.max(14, desk2.clientHeight * 0.26)];
      const d = dimensions();
      return [position.x + (d.w - d.width) / 2, Math.max(0, position.y - parseFloat(getComputedStyle(desk2).getPropertyValue("--top")))];
    }
    function relocate(x2, y2) {
      if (!full()) return;
      const d = dimensions();
      setFloating(true);
      point = { x: x2 + (d.width - d.w) / 2, y: y2 + parseFloat(getComputedStyle(desk2).getPropertyValue("--top")) };
      refresh();
    }
    return {
      travelling,
      current: () => position,
      refresh,
      follow,
      full,
      start,
      move: move2,
      end,
      toggle: toggle2,
      strip,
      relocate,
      open(tray3 = false) {
        nearTray = tray3;
        refresh();
      },
      edge(on) {
        edgeOn = on;
        nearTray = false;
        refresh();
      },
      reset() {
        end();
        point = null;
        nearTray = false;
        setFloating(false);
        refresh();
      }
    };
  }

  // Website/experience/ring-geometry.js
  function drawing(W, H, colors2) {
    const clamp3 = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n)), mix2 = (a, b, t) => a + (b - a) * t;
    function smooth(n) {
      const t = clamp3(n);
      return t * t * (3 - 2 * t);
    }
    function dock(side = "\u53F3", track = H / 2) {
      const top = side === "\u4E0A";
      return {
        side,
        x: top ? clamp3(track, 65, W - 65) : side === "\u53F3" ? W - 7 : 7,
        y: top ? 7 : clamp3(track, 65, H - 65),
        angle: top ? -Math.PI / 2 : 0,
        bend: 0,
        grip: 0
      };
    }
    function pathPoint(s, p, normal = 0) {
      const k = p.bend * 2 * Math.PI / 126;
      const u = (n) => k < 1e-5 ? 0 : (1 - Math.cos(k * n)) / k;
      const v = (n) => k < 1e-5 ? n : Math.sin(k * n) / k;
      const dx = (u(s) - u(p.grip) + normal * Math.cos(k * s)) * (p.side === "\u5DE6" ? -1 : 1);
      const dy = v(s) - v(p.grip) - normal * Math.sin(k * s);
      return [p.x + dx * Math.cos(p.angle) - dy * Math.sin(p.angle), p.y + dx * Math.sin(p.angle) + dy * Math.cos(p.angle)];
    }
    function center(p) {
      let x2 = 0, y2 = 0;
      for (let i = -3; i <= 3; i++) {
        const pt = pathPoint(i * 18, p);
        x2 += pt[0] / 7;
        y2 += pt[1] / 7;
      }
      return [x2, y2];
    }
    function fit(p) {
      if (p.from) {
        const [x0, y0] = center(p.from), [cx, cy] = center(p);
        p = { ...p, x: p.x + mix2(x0, p.to.x, p.travel) - cx, y: p.y + mix2(y0, p.to.y, p.travel) - cy };
      }
      const margin = 7 + 4 * p.bend;
      let xs = [], ys = [];
      for (let i = -63; i <= 63; i += 3) {
        const [x2, y2] = pathPoint(i, p);
        xs.push(x2);
        ys.push(y2);
      }
      return {
        ...p,
        x: p.x + clamp3(0, margin - Math.min(...xs), W - margin - Math.max(...xs)),
        y: p.y + clamp3(0, margin - Math.min(...ys), H - margin - Math.max(...ys))
      };
    }
    function rail(c, pose, variant) {
      const p = pose, [cx, cy] = center(p);
      const icing = variant === "classic" ? 0 : smooth((p.bend - 0.12) / 0.78), length = 57 + 6 * smooth((p.bend - 0.82) / 0.18);
      const pink = variant === "strawberry";
      c.save();
      const pulse = p.pulse || 0;
      c.translate(cx, cy);
      const horizontal = (p.to || p).side === "\u4E0A";
      c.scale(1 + pulse * (horizontal ? 0.66 : -1), 1 + pulse * (horizontal ? -1 : 0.66));
      c.translate(-cx, -cy);
      c.lineCap = c.lineJoin = "round";
      function strip(width, color, dy = 0, wiggle = 0) {
        c.beginPath();
        for (let i = 0; i <= 100; i++) {
          const s = length * (i / 50 - 1);
          const [x2, y2] = pathPoint(s, p, wiggle * (0.78 * Math.sin(0.45 * s) + 0.38 * Math.sin(0.8 * s)));
          if (i) c.lineTo(x2, y2 + dy);
          else c.moveTo(x2, y2 + dy);
        }
        if (p.bend >= 0.999) c.closePath();
        c.strokeStyle = color;
        c.lineWidth = width;
        c.stroke();
      }
      c.shadowColor = "#16203252";
      c.shadowBlur = 10;
      c.shadowOffsetY = 4;
      strip(15 + 6 * icing, "#3f34484a", icing);
      c.shadowColor = "transparent";
      strip(14 + 6 * icing, "#fffcf8");
      if (icing > 0) {
        c.globalAlpha = icing;
        strip(14 + 6 * icing, "#b65d2b", 1.25 * icing);
        strip(14 + 6 * icing, "#e79347");
        strip(14 + 5 * icing, "#ffc675", -0.75 * icing);
        strip(14 + 1.5 * icing, pink ? "#dc6b85" : "#e9ac62", 0.35, icing);
        strip(14 + 1.5 * icing, pink ? "#ff9db6" : "#ffe5b3", -1.2, icing);
        strip(13, pink ? "#ffbdcc" : "#fff2d9", -1.8, icing);
        for (let i = 0; i < 14; i++) {
          let s = -49.5 + i * 9, offset = (i % 2 ? 1 : -1) * (i % 3 ? 4 : 3.2);
          let [x2, y2] = pathPoint(s, p, offset);
          c.beginPath();
          c.moveTo(x2 - 0.95, y2 - 1.6);
          c.lineTo(x2 + 1, y2 + (i % 3 ? -2.8 : -0.25));
          c.strokeStyle = i % 3 ? "#fffef5" : pink ? "#ffeb89" : "#f29b82";
          c.lineWidth = 1.35;
          c.stroke();
        }
        c.globalAlpha = 1;
      }
      colors2.forEach((color, i) => {
        const [x2, y2] = pathPoint((i - 3) * 18, p);
        const dot = (x3, y3, r, color2) => {
          c.beginPath();
          c.arc(x3, y3, r, 0, 2 * Math.PI);
          c.fillStyle = color2;
          c.fill();
        };
        if (icing > 0) dot(x2, y2 + 0.65 * icing, 2.8, "rgba(104,49,22," + icing * 0.29 + ")");
        dot(x2, y2 - 0.48 * icing, 2.5, color);
        if (icing > 0) dot(x2 - 0.8, y2 - 1.55 * icing, 0.8, "rgba(255,255,255," + icing * 0.62 + ")");
      });
      c.restore();
    }
    function curvature(start, x2, y2) {
      const away = start.side === "\u4E0A" ? y2 - 7 : start.side === "\u5DE6" ? x2 - 7 : W - 7 - x2;
      return smooth((away - 4) / 20);
    }
    function held(start, x2, y2, grip, bend = curvature(start, x2, y2)) {
      return fit({ ...start, x: x2, y: y2, grip, bend });
    }
    function nearest(p) {
      const [x2, y2] = center(p);
      return y2 < Math.min(x2, W - x2) ? dock("\u4E0A", x2) : dock(x2 < W / 2 ? "\u5DE6" : "\u53F3", y2);
    }
    function spring(ms) {
      if (ms <= 0 || ms >= 210) return 0;
      return Math.sin(ms * 0.047) * Math.exp(-ms / 80) * (1 - smooth((ms - 155) / 55));
    }
    function settle(p, to, ms) {
      if (ms >= 530) return to;
      const t = clamp3(ms / 340), turn = smooth(t / 0.91);
      const bend = p.bend * (1 - 0.55 * t - 0.45 * smooth(t));
      const pulse = (p.pulse || 0) * (1 - smooth(ms / 100)) + 0.21 * spring(ms - 320) * p.bend;
      return { ...p, from: p, to, travel: smooth(t), angle: mix2(p.angle, to.angle, turn), bend, pulse };
    }
    return { smooth, clamp: clamp3, mix: mix2, rail, pathPoint, center, fit, dock, held, nearest, settle, spring };
  }

  // Website/experience/ring.js
  var reduced = matchMedia("(prefers-reduced-motion:reduce)");
  var skins = [["classic", phrase("\u7ECF\u5178\u5706\u73AF", "Classic")], ["strawberry", phrase("\u8349\u8393\u7CD6\u971C", "Strawberry")], ["vanilla", phrase("\u9999\u8349\u7CD6\u971C", "Vanilla")]];
  function railSettings(doc, select) {
    const row = doc.createElement("div");
    row.className = "setting-row edge-skins";
    row.innerHTML = "<span>" + phrase("\u60AC\u6D6E\u6761\u76AE\u80A4", "Edge bar style") + '</span><div role="group" aria-label="' + phrase("\u60AC\u6D6E\u6761\u76AE\u80A4", "Edge bar style") + '" class="segmented"></div>';
    const group = row.lastElementChild;
    const controls = skins.map(([id, name]) => {
      const button = doc.createElement("button");
      button.type = "button";
      button.dataset.edgeSkin = id;
      const canvas = doc.createElement("canvas");
      canvas.width = canvas.height = 84;
      canvas.style.cssText = "width:26px;height:26px";
      canvas.setAttribute("aria-hidden", "true");
      button.append(canvas, name);
      button.onclick = () => {
        select(id);
        sync(id);
      };
      group.append(button);
      return button;
    });
    function sync(id) {
      for (const button of controls) button.setAttribute("aria-pressed", String(button.dataset.edgeSkin === id));
    }
    doc.querySelector("#solid-toggle").closest("label").before(row);
    const style = doc.createElement("style");
    style.textContent = "body:not(.windows) .edge-skins{display:none}.windows .edge-skins{flex-wrap:wrap;gap:6px}.windows .edge-skins button{display:grid;gap:3px;justify-items:center;font-size:12px;padding:5px 8px}";
    doc.head.append(style);
    return (id, colors2) => {
      sync(id);
      const g = drawing(100, 100, colors2);
      for (const button of controls) {
        const context = button.firstChild.getContext("2d");
        context.setTransform(1.2, 0, 0, 1.2, -18, -18);
        context.clearRect(0, 0, 100, 100);
        g.rail(context, g.held(g.dock(), 30, 50, 0, 1), button.dataset.edgeSkin);
      }
    };
  }
  function setupRing(desk2, edge2, interrupt, style, follow = () => {
  }) {
    const surface = desk2.querySelector(".rail-motion"), canvas = surface.querySelector("canvas"), ctx = canvas.getContext("2d");
    const track = desk2.querySelector(".windows-dots"), bar = track.parentElement;
    const note = desk2.querySelector("#panel");
    let colors2 = [], W, H, geo, pose, gesture, raf, skipClick = false, previewing = false;
    function update(pages2) {
      const palette2 = pages2.map((page) => page.color);
      if (palette2.join() === colors2.join()) return;
      colors2 = palette2;
      geo = drawing(W, H, colors2);
    }
    let fraction = 0.5;
    function place(p, remember = true) {
      if (remember) fraction = p.side === "\u4E0A" ? p.x / W : p.y / H;
      pose = p;
      bar.dataset.side = p.side;
      bar.style.right = (p.side === "\u53F3" ? 0 : p.side === "\u5DE6" ? W : W - p.x) + "px";
      bar.style.top = (p.side === "\u4E0A" ? 0 : p.y) + "px";
      bar.style.visibility = "";
      surface.hidden = true;
      desk2.classList.remove("rolling");
      follow(p);
    }
    function resize(reset = false) {
      cancelAnimationFrame(raf);
      gesture = null;
      previewing = false;
      const side = reset ? "\u53F3" : pose?.side || "\u53F3";
      if (reset) fraction = 0.5;
      W = desk2.clientWidth;
      H = note ? desk2.closest(".on-board") && innerWidth > 780 ? desk2.clientHeight - desk2.querySelector(".bar").offsetHeight : note.offsetHeight : desk2.clientHeight - desk2.querySelector(".desktop-line").offsetHeight;
      if (!W || !H) return;
      surface.style.height = H + "px";
      const d = Math.min(devicePixelRatio || 1, 3);
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(H * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      geo = drawing(W, H, colors2);
      place(geo.dock(side, (side === "\u4E0A" ? W : H) * fraction), false);
    }
    function paint(p) {
      surface.hidden = false;
      bar.style.visibility = "hidden";
      ctx.clearRect(0, 0, W, H);
      geo.rail(ctx, p, style());
      if (!desk2.classList.contains("showing")) {
        const [x2, y2] = geo.center(p.from || p);
        follow(pose, { x: x2, y: y2 }, p.to, p.travel);
      }
    }
    function stopPreview() {
      if (!previewing) return;
      cancelAnimationFrame(raf);
      previewing = false;
      place(pose);
    }
    function preview() {
      if (!geo || !pose || gesture) return;
      stopPreview();
      edge2.clear();
      cancelAnimationFrame(raf);
      previewing = true;
      const from = pose, started = performance.now();
      const dx = from.side === "\u4E0A" ? 0 : (from.side === "\u5DE6" ? 1 : -1) * Math.min(W * 0.19, 114);
      const dy = from.side === "\u4E0A" ? Math.min(H * 0.23, 88) : 0;
      const held = geo.held(from, from.x + dx, from.y + dy, 0);
      function tick(now) {
        const ms = now - started;
        if (ms > 1650) {
          stopPreview();
          return;
        }
        if (reduced.matches) paint(held);
        else if (ms < 430) {
          const t = geo.smooth(ms / 430);
          paint(geo.held(from, from.x + dx * t, from.y + dy * t, 0, geo.smooth(t * 1.35)));
        } else if (ms < 1120) paint(held);
        else paint(geo.fit(geo.settle(held, from, ms - 1120)));
        raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
    }
    function release(p) {
      const to = geo.nearest(p);
      if (reduced.matches) {
        place(to);
        return;
      }
      const start = performance.now();
      function tick(now) {
        const ms = Math.max(0, now - start);
        if (ms >= 530) {
          place(to);
          return;
        }
        paint(geo.fit(geo.settle(p, to, ms)));
        raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
    }
    function movie2(t) {
      const from = geo.dock(), to = geo.dock("\u53F3", H * 0.31);
      const a = 7470, b = 8160, c = b + 340;
      if (t < a || t >= c || reduced.matches) {
        const end = t < b ? from : to;
        if (!surface.hidden || pose.y !== end.y || pose.side !== end.side) place(end);
        return [end.x, end.y];
      }
      const progress = geo.smooth((t - a) / (b - a));
      const x2 = from.x - Math.min(92, W * 0.18) * Math.sin(Math.PI * progress * 0.83);
      const y2 = geo.mix(from.y, to.y, progress);
      const held = geo.held(from, x2, y2, 0);
      if (t < b) {
        paint(held);
        return geo.pathPoint(0, held);
      }
      paint(geo.fit(geo.settle(held, to, t - b)));
      return [geo.mix(x2, to.x, geo.smooth((t - b) / 340)), to.y];
    }
    function endMovie() {
      if (!surface.hidden && geo) place(geo.dock("\u53F3", H * 0.31));
    }
    track.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || gesture || !geo) return;
      interrupt();
      cancelAnimationFrame(raf);
      edge2.clear();
      const rect = desk2.getBoundingClientRect();
      const grip = geo.clamp(pose.side === "\u4E0A" ? e.clientX - rect.left - pose.x : e.clientY - rect.top - pose.y, -54, 54);
      gesture = { x: e.clientX, y: e.clientY, id: e.pointerId, rect, grip };
      e.target.setPointerCapture(e.pointerId);
    });
    desk2.addEventListener("pointermove", (e) => {
      if (!gesture || gesture.id !== e.pointerId) return;
      const { x: x2, y: y2, grip, rect } = gesture;
      if (!gesture.p && Math.hypot(e.clientX - x2, e.clientY - y2) < 5) return;
      if (!gesture.p) {
        desk2.setPointerCapture(e.pointerId);
        edge2.clear();
        desk2.classList.add("rolling");
      }
      gesture.p = geo.held(pose, e.clientX - rect.left, e.clientY - rect.top, grip);
      paint(gesture.p);
    });
    desk2.addEventListener("pointerup", (e) => {
      if (!gesture || gesture.id !== e.pointerId) return;
      const p = gesture.p;
      gesture = null;
      if (p) {
        skipClick = true;
        release(p);
      }
    }, true);
    desk2.addEventListener("pointerdown", () => {
      skipClick = false;
    }, true);
    desk2.addEventListener("click", (e) => {
      if (skipClick && e.detail) {
        e.stopPropagation();
        skipClick = false;
      }
    }, true);
    function cancel() {
      if (gesture) {
        skipClick = true;
        gesture = null;
        place(pose);
      }
    }
    desk2.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") cancel();
    });
    resize();
    new ResizeObserver(() => {
      if (!gesture && !desk2.classList.contains("showing")) resize();
    }).observe(desk2);
    return { position: () => pose, reset: () => resize(true), resize: () => resize(), update, movie: movie2, endMovie, preview, stopPreview };
  }

  // Website/quick-panels.js
  var en = document.documentElement.lang === "en";
  var label = (zh, english2) => en ? english2 : zh;
  var count = (page) => en ? page.remaining + " left" : page.remaining + " \u9879\u5F85\u529E";
  var heading = (page) => page.lines[0] || (page.tasks.length ? label("\u5F85\u529E\u6E05\u5355", "To-do list") : label("\u7A7A\u767D\u4FBF\u7B7E", "Empty page"));
  function appearance(element, state) {
    element.dataset.mode = state.skin === "moon" ? "dark" : state.theme;
    const artwork = state.decorations && ["moon", "ink", "citrus", "sea", "sakura", "manuscript"].includes(state.skin);
    element.style.setProperty("--art", artwork ? 'url("demo/assets/skins/' + state.skin + '.webp")' : "none");
  }
  function dots(group, pages2, selected, pick2, preview) {
    pages2.forEach((page, index) => {
      let dot = group.children[index];
      if (!dot) {
        dot = document.createElement("button");
        dot.style.setProperty("--dot", page.color);
        dot.onclick = () => pick2(index);
        if (preview) dot.onpointerenter = (event) => {
          if (!event.buttons && event.pointerType !== "touch") preview(index);
        };
        group.append(dot);
      }
      dot.setAttribute("aria-label", page.name);
      dot.setAttribute("aria-pressed", String(selected === index));
    });
  }
  function setupWidget(open2, toggle2, prefix = "") {
    const card = document.querySelector("#" + prefix + "widget-note");
    const body = document.querySelector("#" + prefix + "widget-body");
    const group = document.querySelector("#" + prefix + "widget-pages");
    let selected = 2;
    let state;
    const pick2 = (index) => {
      selected = index;
      render(state);
    };
    card.querySelector("#" + prefix + "widget-open").onclick = () => open2(selected);
    function render(next) {
      state = next;
      if (prefix) selected = Math.max(0, state.pages.findIndex((page2) => page2.id === state.pageID));
      const page = state.pages[selected];
      dots(group, state.pages, selected, pick2);
      appearance(card, state);
      card.style.setProperty("--dot", page.color);
      card.querySelector("strong").textContent = page.name;
      card.querySelector(".quick-meta span").textContent = count(page);
      card.querySelector("b").textContent = heading(page);
      const focused = body.contains(document.activeElement) ? document.activeElement.dataset.task : null;
      body.replaceChildren();
      if (!page.tasks.length) body.textContent = page.lines.slice(1).join("\n");
      for (const task of page.widgetTasks) {
        const button = document.createElement("button");
        button.dataset.task = task.index;
        button.setAttribute("role", "checkbox");
        button.setAttribute("aria-checked", String(task.done));
        button.textContent = task.text;
        button.onclick = () => toggle2({ pageID: page.id, revision: page.revision, index: task.index });
        body.append(button);
        if (button.dataset.task === focused) button.focus({ preventScroll: true });
      }
    }
    return render;
  }
  function setupQuickPanels(container, { open: open2, present, dismiss, interact, reposition, toggle: toggle2 }) {
    const box = document.createElement("div");
    box.hidden = true;
    box.className = "quick-panel";
    box.innerHTML = '<div class="quick-card quick-head"><div class="quick-dots"></div><strong></strong><small></small><button class="expand"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12V5h7M5 5l14 14m-7 0h7v-7"/></svg></button></div><div class="quick-card quick-summary"><span class="quick-meta"><span></span><span></span></span><b></b><span class="lines"></span></div>';
    container.append(box);
    const head = box.querySelector(".quick-head"), group = box.querySelector(".quick-dots");
    const summary = box.querySelector(".quick-summary"), expand = box.querySelector(".expand");
    expand.setAttribute("aria-label", label("\u5C55\u5F00\u4FBF\u7B7E", "Expand note"));
    let state, index, mode, delay, leave, drag2, moved, lastWheel = 0;
    let x2 = 0, y2 = 0;
    const folded = () => mode === "strip";
    const pick2 = (i) => {
      if (mode && !drag2) {
        index = i;
        render();
      }
    };
    function render() {
      const page = state.pages[index];
      dots(group, state.pages, index, open2, pick2);
      head.querySelector("strong").textContent = page.name;
      head.querySelector("small").textContent = count(page);
      expand.onclick = () => open2(index);
      summary.querySelector(".quick-meta span").textContent = String(index + 1).padStart(2, "0") + "   " + page.name;
      summary.querySelector(".quick-meta span:last-child").textContent = count(page) + "  \u203A";
      summary.querySelector("b").textContent = heading(page);
      const tasks = page.tasks.filter((task) => !task.done).slice(0, folded() ? 3 : 1);
      const text = page.lines[1] || (page.tasks.length ? label("\u5F85\u529E\u5DF2\u5168\u90E8\u5B8C\u6210", "All done") : label("\u70B9\u51FB\u5F00\u59CB\u4E66\u5199", "Click to write"));
      const lines = summary.querySelector(".lines");
      lines.replaceChildren();
      if (folded() && tasks.length) {
        for (const task of tasks) {
          const button = document.createElement("button");
          button.textContent = task.text;
          button.setAttribute("aria-label", label("\u6807\u8BB0\u5B8C\u6210\uFF1A", "Mark complete: ") + task.text);
          button.onclick = () => toggle2({ pageID: page.id, revision: page.revision, index: task.index });
          lines.append(button);
        }
      } else if (tasks.length) lines.textContent = "\u25CB  " + tasks[0].text;
      else if (!folded() || page.lines[1] || page.tasks.length) lines.textContent = text;
      for (const card of [head, summary]) appearance(card, state);
    }
    function place(left, top) {
      const limit = Math.max(0, (container.clientWidth - box.offsetWidth) / 2);
      x2 = Math.max(-limit, Math.min(limit, left));
      y2 = Math.min(Math.max(0, top), container.clientHeight - box.offsetTop - head.offsetHeight - 12);
      box.style.transform = "translate(" + x2 + "px," + y2 + "px)";
      box.classList.toggle("above", y2 + box.offsetTop + 190 > container.clientHeight);
    }
    function hide() {
      clearTimeout(delay);
      clearTimeout(leave);
      head.classList.remove("dragging");
      mode = drag2 = null;
      box.hidden = true;
    }
    function show(next, left = 0, top = 0) {
      if (!state) return;
      hide();
      mode = next;
      index = state.pages.findIndex((page) => page.id === state.pageID);
      if (index === -1) index = 2;
      box.classList.toggle("strip", folded());
      box.hidden = false;
      summary.hidden = folded();
      summary.tabIndex = folded() ? -1 : 0;
      if (folded()) summary.removeAttribute("role");
      else summary.setAttribute("role", "button");
      moved = false;
      if (next === "menu" && container.closest(".on-board") && innerWidth > 780) {
        const icon = container.querySelector("#tray").getBoundingClientRect();
        left = icon.left + icon.width / 2 - container.getBoundingClientRect().left - container.clientWidth / 2;
      }
      place(left, top);
      render();
      present(mode);
    }
    function enter(event) {
      clearTimeout(leave);
      if (!folded() || event.pointerType === "touch" || event.buttons) return;
      delay = setTimeout(() => {
        if (!drag2) summary.hidden = false;
      }, 180);
    }
    function away() {
      clearTimeout(delay);
      leave = setTimeout(() => {
        if (folded()) summary.hidden = true;
        else if (mode === "menu" && !box.contains(document.activeElement)) {
          hide();
          dismiss();
        }
      }, 160);
    }
    box.onpointerenter = enter;
    box.onpointerleave = away;
    box.onfocusout = () => {
      if (!box.matches(":hover")) away();
    };
    box.onkeydown = (event) => {
      if (event.key === "Escape" && mode === "menu") {
        hide();
        dismiss();
      }
      if (event.target === summary && !folded() && ["Enter", " "].includes(event.key)) {
        event.preventDefault();
        open2(index);
      }
    };
    summary.onclick = () => {
      if (!folded()) open2(index);
    };
    box.addEventListener("wheel", (event) => {
      if (event.ctrlKey || !event.deltaY || drag2 || folded() || !group.contains(event.target)) return;
      if (index + Math.sign(event.deltaY) < 0 || index + Math.sign(event.deltaY) >= state.pages.length) return;
      event.preventDefault();
      interact();
      if (event.timeStamp - lastWheel < 180) return;
      lastWheel = event.timeStamp;
      pick2((index + Math.sign(event.deltaY) + state.pages.length) % state.pages.length);
    }, { passive: false });
    box.onpointerdown = (event) => {
      interact();
      moved = false;
      if (folded() && head.contains(event.target) && event.button === 0 && event.isPrimary) {
        drag2 = { left: event.clientX - x2, top: event.clientY - y2, id: event.pointerId };
      }
    };
    function move2(event) {
      if (!drag2 || event.pointerId !== drag2.id) return;
      const left = event.clientX - drag2.left, top = event.clientY - drag2.top;
      if (!moved && Math.hypot(left - x2, top - y2) < 4) return;
      if (!moved) {
        moved = true;
        clearTimeout(delay);
        head.classList.add("dragging");
        head.setPointerCapture(event.pointerId);
        summary.hidden = true;
      }
      place(left, top);
    }
    function release(event) {
      if (event.pointerId !== drag2?.id) return;
      head.classList.remove("dragging");
      if (moved) reposition?.(x2, y2);
      drag2 = null;
    }
    window.addEventListener("pointermove", move2);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("resize", () => {
      if (mode) place(x2, y2);
    });
    box.addEventListener("click", (event) => {
      if (moved && event.detail) event.stopPropagation();
    }, true);
    return {
      update(next) {
        state = next;
        if (mode) render();
      },
      show,
      hide,
      away,
      hover() {
        clearTimeout(leave);
        if (!mode && state) delay = setTimeout(() => show("menu", -102), state.hoverDelay);
      }
    };
  }

  // Website/experience/rail.js
  var easeIn = (t) => 1 - (1 - t) ** 3.7;
  var easeOut = (t) => 1 - t * t * (2 - t);
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  function setupEdge(group, open2, interrupt = () => {
  }) {
    const rail = group.parentElement;
    const paper2 = document.createElement("button");
    paper2.className = "rail-paper";
    paper2.tabIndex = -1;
    paper2.innerHTML = "<span></span><b></b>";
    paper2.hidden = true;
    rail.prepend(paper2);
    let pages2 = [], visible = -1, target = -1, amount = 0, initial = 0, start = 0, phase = "", raf = 0, leave;
    let manual = false, pressed = null;
    const dots2 = group.children;
    function aim(index) {
      if (index === target) return;
      dots2[target]?.classList.remove("pointed");
      target = index;
      dots2[target]?.classList.add("pointed");
      rail.classList.toggle("spread", target >= 0);
    }
    function label2() {
      const page = pages2[visible];
      if (!page) return;
      paper2.style.setProperty("--dot", page.color);
      paper2.firstElementChild.textContent = String(visible + 1).padStart(2, "0");
      paper2.lastElementChild.textContent = page.name;
      paper2.setAttribute("aria-label", (document.documentElement.lang === "en" ? "Open " : "\u6253\u5F00") + page.name);
    }
    function draw(index, value) {
      const changed = visible !== index;
      visible = index;
      amount = value;
      paper2.hidden = visible < 0 || value <= 0;
      if (changed) label2();
      if (paper2.hidden) return;
      const x2 = 12 - 81 * amount, y2 = (visible - 3) * 18 - 53 - 17 * amount, angle = -25 + 7 * amount;
      paper2.style.transform = "translate(" + x2 + "px," + y2 + "px) rotate(" + angle + "deg)";
      paper2.style.opacity = Math.min(1, amount * 2.5);
      paper2.style.pointerEvents = target === visible ? "auto" : "none";
    }
    function begin(next, now) {
      initial = amount;
      phase = next;
      start = now;
      if (!raf) raf = requestAnimationFrame(advance);
    }
    function advance(now) {
      raf = 0;
      const t = Math.max(0, Math.min(1, (now - start) / (phase === "out" ? 78 : 165)));
      if (phase === "out") {
        draw(visible, initial * easeOut(t));
        if (t === 1) {
          draw(target, 0);
          if (target >= 0) begin("in", now);
          else phase = "";
          return;
        }
      } else {
        draw(visible, initial + (1 - initial) * easeIn(t));
        if (t === 1) {
          phase = "";
          return;
        }
      }
      raf = requestAnimationFrame(advance);
    }
    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      phase = "";
    }
    function clear() {
      clearTimeout(leave);
      stop();
      manual = false;
      aim(-1);
      draw(-1, 0);
    }
    function point(index) {
      clearTimeout(leave);
      if (target === index) return;
      aim(index);
      if (reduce.matches) {
        stop();
        draw(index, index < 0 ? 0 : 1);
        return;
      }
      if (amount === 0 || visible === index) {
        draw(index, amount);
        if (index < 0) stop();
        else begin("in", performance.now());
      } else if (phase !== "out") {
        paper2.style.pointerEvents = "none";
        begin("out", performance.now());
      }
    }
    function movie2(time) {
      if (manual || raf) clear();
      if (time >= 8590 && time < 8960) {
        aim(0);
        draw(0, reduce.matches ? 1 : easeIn(Math.min(1, (time - 8590) / 165)));
        return;
      }
      const n = time < 480 || time >= 1940 ? -1 : time < 940 ? 0 : time < 1380 ? 1 : 2;
      aim(n);
      if (n < 0) {
        draw(-1, 0);
        return;
      }
      if (reduce.matches) {
        draw(n, 1);
        return;
      }
      const elapsed = time - [480, 940, 1380][n];
      if (n > 0 && elapsed < 78) draw(n - 1, easeOut(elapsed / 78));
      else draw(n, easeIn(Math.min(1, (elapsed - (n ? 78 : 0)) / 165)));
    }
    function visit(index) {
      if (!pages2[index]) return;
      interrupt();
      clear();
      open2(index);
    }
    function hover(index) {
      interrupt();
      manual = true;
      point(index);
    }
    paper2.onclick = () => {
      if (visible === target) visit(visible);
    };
    rail.addEventListener("pointerenter", () => clearTimeout(leave));
    rail.addEventListener("pointerleave", () => {
      if (manual) leave = setTimeout(() => {
        manual = false;
        point(-1);
      }, 55);
    });
    rail.addEventListener("focusout", (e) => {
      if (!rail.contains(e.relatedTarget) && !rail.matches(":hover")) {
        manual = false;
        point(-1);
      }
    });
    rail.addEventListener("pointerdown", (e) => {
      pressed = [e.clientX, e.clientY];
    });
    rail.addEventListener("click", (e) => {
      if (pressed && e.detail && Math.max(Math.abs(e.clientX - pressed[0]), Math.abs(e.clientY - pressed[1])) > 5) e.stopPropagation();
      pressed = null;
    }, true);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && manual) clear();
    });
    function update(next) {
      pages2 = next.pages;
      pages2.forEach((page, i) => {
        let dot = dots2[i];
        if (!dot) {
          dot = document.createElement("button");
          dot.onpointerenter = (e) => {
            if (!e.buttons && e.pointerType !== "touch") hover(i);
          };
          dot.onfocus = () => {
            if (dot.matches(":focus-visible")) hover(i);
          };
          dot.onclick = () => visit(i);
          group.append(dot);
        }
        dot.style.setProperty("--dot", page.color);
        dot.setAttribute("aria-pressed", String(page.id === next.pageID));
        dot.setAttribute("aria-label", page.name);
      });
      label2();
    }
    return { update, clear, point, movie: movie2 };
  }

  // Website/experience/chat.js
  function setupChat(showNote) {
    const $3 = (s) => document.querySelector(s);
    const desk2 = $3("#worktop"), note = $3("#scene-note"), album = $3(".album"), chat = $3(".conversation");
    const play = $3("#play-scene"), replay = $3("#replay-scene"), cue = $3(".scene-cue"), progress = $3(".scene-progress i");
    const key = $3("#keychord"), reply = $3(".reply"), draft = $3(".compose span");
    const reduce2 = matchMedia("(prefers-reduced-motion:reduce)");
    const title = note.querySelector("strong"), list = [...note.querySelectorAll(".scene-lines div")];
    const lines = [phrase("\u7ED9\u76F8\u673A\u5145\u7535", "Charge the camera"), phrase("\u5E26\u4E0A\u957F\u7126\u955C\u5934", "Pack the telephoto lens"), phrase("\u770B\u770B\u65E5\u51FA\u65F6\u95F4", "Check the sunrise time")];
    const pointer = $3("#pointer svg").cloneNode(true);
    pointer.classList.add("story-pointer");
    desk2.append(pointer);
    const duration = 15700;
    function movePointer() {
      if (time < 8800 || time >= 15100 || manual) {
        pointer.style.opacity = "0";
        return;
      }
      const box = desk2.getBoundingClientRect();
      const position = (el, x3 = 0.5, y3 = 0.5) => {
        const r = el.getBoundingClientRect();
        return [r.left - box.left + r.width * x3, r.top - box.top + r.height * y3];
      };
      const points = [
        [8810, position(title, 0.53)],
        [9540, position(note.querySelector(".glyph"))],
        [9870, position(note.querySelector(".glyph"))],
        [10400, position(draft.parentNode, 0.35)],
        [11470, position(draft.parentNode, 0.93)],
        [11900, position(draft.parentNode, 0.93)],
        [12790, position(note.querySelector(".scene-head"), 0.65)],
        [13240, position(note.querySelector(".scene-head"), 0.62)],
        [13890, position(list[0], 0.03)],
        [14400, position(list[0], 0.03)],
        [15100, position(list[0], 0.42)]
      ];
      const k = Math.max(1, points.findIndex(([t]) => t >= time));
      const [a, pos] = points[k - 1], [b, end] = points[k], mix2 = ramp2(a, b);
      const [x2, y2] = pos.map((v, i) => v + (end[i] - v) * mix2);
      const press = [9760, 11800, 14080].some((t) => Math.abs(time - t) < 95);
      pointer.style.transform = "translate(" + (x2 - 3) + "px," + (y2 - 2) + "px) scale(" + (press ? 0.77 : 1) + ")";
      pointer.style.opacity = ramp2(8810, 9160) * (1 - ramp2(14400, 15060));
    }
    let time = 0, frame = 0, base = 0, inView = false, paused = false, manual = false;
    const clamp3 = (x2) => Math.max(0, Math.min(1, x2));
    const ramp2 = (a, b) => {
      const v = clamp3((time - a) / (b - a));
      return v * v * (3 - 2 * v);
    };
    const write = (node, value, start2, end) => {
      const text = value.slice(0, Math.floor(value.length * clamp3((time - start2) / (end - start2))));
      if (node.textContent !== text) node.textContent = text;
      node.classList.toggle("typing", time >= start2 && time < end);
    };
    function say(text) {
      if (cue.textContent !== text) cue.textContent = text;
    }
    function control() {
      const ended = time >= duration;
      play.hidden = ended;
      play.setAttribute("aria-label", paused ? phrase("\u7EE7\u7EED\u573A\u666F\u6F14\u793A", "Resume scene") : phrase("\u6682\u505C\u573A\u666F\u6F14\u793A", "Pause scene"));
      play.querySelector("path").setAttribute("d", paused ? "M7 5v14l11-7Z" : "M8 5v14M16 5v14");
      replay.classList.toggle("ended", ended);
    }
    function draw() {
      const folded = time >= 9780;
      chat.style.setProperty("--invited", ramp2(220, 650));
      chat.style.setProperty("--reminded", ramp2(1470, 1880));
      chat.style.setProperty("--answered", ramp2(11870, 12230));
      write(draft, time >= 11870 ? "" : reply.textContent, 10550, 11600);
      key.classList.toggle("struck", time >= 2900 && time < 3350);
      const appear = ramp2(3100, 3570);
      note.style.opacity = appear;
      note.style.transform = "translateY(" + (1 - appear) * -18 + "px) scale(" + (0.91 + 0.09 * appear) + ")";
      note.classList.toggle("folded", folded);
      note.querySelector("use").setAttribute("href", folded ? "#expand" : "#i-collapse");
      note.style.setProperty("--fold", ramp2(9760, 10150));
      note.style.setProperty("--summary", ramp2(12750, 13100));
      const body = note.querySelector(".scene-paper");
      body.style.opacity = 1 - ramp2(9570, 9900) + ramp2(12750, 13100);
      write(title, phrase("\u5468\u516D\uFF0C\u53BB\u6D77\u8FB9\u3002", "Saturday by the sea"), 3750, 4960);
      list.forEach((el, index) => {
        const start2 = 5240 + index * 1270;
        el.style.visibility = time < start2 ? "hidden" : "visible";
        write(el, lines[index], start2 + 115, start2 + 1040);
      });
      list[0].classList.toggle("checked", time >= 14080);
      note.classList.toggle("check", time >= 13860 && time < 14260);
      movePointer();
      progress.style.transform = "scaleX(" + time / duration + ")";
      say(time < 2850 ? phrase("\u5C0F\u6EE1\u53D1\u6765\u4E00\u5F20\u6D77\u8FB9\u7684\u7167\u7247\u3002", "Mia sends a photo of the coast.") : time < 5100 ? phrase("\u6309\u4E0B\u5FEB\u6377\u952E\uFF0C\u53EB\u51FA Jot\u3002", "Press the shortcut to open Jot.") : time < 9720 ? phrase("\u987A\u624B\u5217\u597D\u51FA\u53D1\u6E05\u5355\u3002", "Make a quick packing list.") : time < 12750 ? phrase("\u6298\u53E0\u4FBF\u7B7E\uFF0C\u63A5\u7740\u56DE\u6D88\u606F\u3002", "Fold the note and get back to the chat.") : time < 14080 ? phrase("\u60AC\u505C\u67E5\u770B\u5F85\u529E\u3002", "Hover to check the list.") : phrase("\u76F8\u673A\u5145\u597D\u7535\u4E86\uFF0C\u52FE\u6389\u4E00\u9879\u3002", "Camera charged. Check it off."));
      if (time >= duration) {
        control();
        if (manual) say(phrase("\u8FD9\u91CC\u548C\u4E0A\u65B9\u5171\u7528\u540C\u4E00\u9875\u4FBF\u7B7E\u3002", "You\u2019re writing on the same page as above."));
      }
    }
    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    function run() {
      stop();
      if (!inView || document.hidden || paused || manual || time >= duration) return;
      base = performance.now() - time;
      const tick = (now) => {
        time = Math.min(duration, Math.max(0, now - base));
        draw();
        if (time < duration) frame = requestAnimationFrame(tick);
        else frame = 0;
      };
      frame = requestAnimationFrame(tick);
    }
    function manualMode() {
      if (manual) return;
      stop();
      manual = true;
      desk2.classList.add("exploring");
      time = duration;
      draw();
    }
    function photos(on) {
      album.hidden = !on;
      chat.hidden = on;
      desk2.querySelectorAll(".app-name").forEach((el) => el.textContent = on ? phrase("\u7167\u7247", "Photos") : phrase("\u4FE1\u606F", "Messages"));
    }
    $3(".shared-shot").onclick = () => {
      manualMode();
      showNote(false);
      photos(true);
    };
    $3(".chat-back").onclick = () => {
      photos(false);
      $3(".shared-shot").focus({ preventScroll: true });
    };
    desk2.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !album.hidden) photos(false);
    });
    play.onclick = () => {
      paused = !paused;
      control();
      run();
    };
    function start() {
      showNote(false);
      photos(false);
      manual = false;
      paused = false;
      desk2.classList.remove("exploring");
      time = reduce2.matches ? duration : 0;
      draw();
      control();
      run();
    }
    replay.onclick = () => {
      if (reduce2.matches) return;
      start();
    };
    document.addEventListener("visibilitychange", run);
    reduce2.addEventListener("change", () => {
      if (!manual) start();
    });
    new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      inView = entry.intersectionRatio >= 0.43;
      run();
    }, { threshold: [0, 0.43] }).observe(desk2);
    start();
    return { manualMode, reset: start };
  }

  // Website/experience/coast.js
  function createCoast(live2, send2) {
    const $3 = (s) => document.querySelector(s), all2 = (s) => [...document.querySelectorAll(s)];
    const root2 = document.documentElement, section = $3("#themes"), samples2 = $3("#samples");
    const windowNote = $3("#local-note"), key = $3("#keychord"), tray2 = $3("#local-tray");
    const ids = ["moon", "sea", "citrus", "mint", "sakura", "manuscript", "grid", "ink", "cream", "marker", "default"];
    const tints = ["#6262b0", "#64b4ec", "#f08e43", "#6fb69a", "#ee91b7", "#d4a36b", "#8dadbc", "#8f9d94", "#e6c582", "#cdd863", "#d7bdc4"];
    const frames = all2("#local-note iframe,.sheets iframe");
    const primary = $3("#theme-demo");
    const editorScript = phrase("mini-edit.js?v=394ef5ab2852", "mini-edit-en.js?v=bd02f3117444");
    const reduced3 = matchMedia("(prefers-reduced-motion:reduce)");
    const current = () => live2.contentWindow.sharedNote?.();
    let state, tracking, active = "sea", palette2 = [], platform2, photo = 0;
    const at = (delta) => ids[(ids.indexOf(active) + delta + ids.length) % ids.length];
    const title = (id) => palette2.find((item) => item.id === id)?.name || "";
    let focusPage = null;
    const visible = (on) => {
      if (!on) focusPage = null;
      windowNote.hidden = !on;
      key.setAttribute("aria-expanded", String(on));
      tray2.setAttribute("aria-expanded", String(on));
      $3("#key-action").textContent = on ? phrase("\u70B9\u6309\u6536\u8D77\u4FBF\u7B7E", "Click to hide Jot") : phrase("\u70B9\u6309\u5524\u8D77\u4FBF\u7B7E", "Click to open Jot");
      $3("#worktop").classList.toggle("opened", on);
    };
    const chat = setupChat(visible);
    function open2(index) {
      chat.manualMode();
      focusPage = state?.pages[index]?.id ?? state?.pageID;
      if (Number.isInteger(index) && state?.pages[index]?.id !== state?.pageID) {
        send2("jot-demo-open", { index });
      }
      visible(true);
      render();
    }
    key.onclick = tray2.onclick = () => windowNote.hidden ? open2() : visible(false);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !windowNote.hidden) visible(false);
    });
    function showPhoto(i) {
      const list = all2(".film button"), main = $3("#photo-switch img");
      photo = i;
      list.forEach((item, num) => item.setAttribute("aria-pressed", String(num === photo)));
      main.src = list[i].firstChild.src;
      main.alt = list[i].getAttribute("aria-label");
      $3("#photo-num").textContent = photo + 1 + " / " + list.length;
      if (!reduced3.matches) main.animate([{ opacity: 0.5, scale: 1.03 }, { opacity: 1, scale: 1 }], { duration: 350, easing: "ease-out" });
    }
    all2(".film button").forEach((button, i) => button.onclick = () => showPhoto(i));
    $3("#photo-switch").onclick = () => showPhoto((photo + 1) % 3);
    $3("#worktop").addEventListener("click", (e) => {
      if (!e.target.closest("button,#local-note,.quick-card")) visible(false);
    });
    const take = $3("#take-note");
    take.onclick = () => {
      const file = live2.contentWindow.takeNote?.();
      if (!file) return;
      const a = document.createElement("a");
      a.download = file.name;
      a.href = URL.createObjectURL(new Blob([file.text], { type: "text/markdown;charset=utf-8" }));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3e4);
    };
    const expand = $3("#all-questions");
    expand.onclick = () => {
      const more = $3("#further");
      more.hidden = !more.hidden;
      expand.setAttribute("aria-expanded", String(!more.hidden));
      expand.querySelector("span").textContent = more.hidden ? phrase("\u67E5\u770B\u66F4\u591A\u95EE\u9898", "More questions") : phrase("\u6536\u8D77\u66F4\u591A\u95EE\u9898", "Fewer questions");
      if (more.hidden) expand.scrollIntoView({ block: "nearest" });
    };
    function save(pageID, json) {
      const source = current();
      if (!source || source.pageID !== pageID || source.editor.isDestroyed || source.editor.view.composing) return;
      if (JSON.stringify(source.editor.getJSON()) !== JSON.stringify(json)) source.editor.commands.setContent(json);
    }
    function render() {
      const source = current();
      if (!state || !source || source.editor.isDestroyed || source.pageID !== state.pageID) return;
      if (tracking !== source.editor) {
        tracking?.off("update", render);
        tracking = source.editor;
        tracking.on("update", render);
      }
      const index = state.pages.findIndex((page2) => page2.id === source.pageID);
      if (index < 0) return;
      const page = state.pages[index], doc = tracking.getJSON();
      take.disabled = !tracking.getText().trim();
      take.innerHTML = take.disabled ? phrase("\u5F53\u524D\u9875\u8FD8\u6CA1\u5199\u5185\u5BB9", "This page is empty") : '<svg aria-hidden="true" class="glyph"><use href="#down"/></svg>' + phrase("\u5BFC\u51FA\u521A\u624D\u8BD5\u5199\u7684\u8FD9\u4E00\u9875", "Export your note");
      for (const frame of frames) {
        const sample = frame.parentElement.classList.contains("wing");
        if (!frame.contentDocument?.querySelector("header")) continue;
        const body = frame.contentDocument.body;
        const id = at(Number(frame.parentElement.dataset.delta || 0));
        body.dataset.skin = id;
        body.classList.toggle("dark", state.theme === "dark");
        body.style.setProperty("--accent", page.color);
        body.style.setProperty("--note-font-family", ["grid", "cream", "mint", "sakura", "ink"].includes(id) ? '"Jot WenKai",var(--font-ui)' : ["moon", "manuscript"].includes(id) ? '"Songti SC","STSong",serif' : "var(--font-ui)");
        if (sample) {
          body.querySelector("header strong").textContent = title(id);
          continue;
        }
        if (!frame.contentWindow.showNote) continue;
        body.querySelector("header strong").textContent = page.name;
        const num = body.querySelector("header span");
        if (num) num.textContent = "0" + (index + 1) + " / 07";
        frame.contentWindow.showNote(page.id, doc, save);
        if (windowNote.contains(frame) && !windowNote.hidden && focusPage === page.id) {
          focusPage = null;
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (windowNote.hidden || state?.pageID !== page.id || document.activeElement === primary) return;
            const area = frame.contentDocument.querySelector(".tiptap");
            if (area && frame.contentDocument.activeElement !== area) area.focus({ preventScroll: true });
          }));
        }
      }
    }
    function showSkin(id) {
      if (!ids.includes(id)) return;
      active = id;
      section.style.setProperty("--wash", tints[ids.indexOf(id)]);
      $3("#skin-name").textContent = title(id);
      for (const btn of samples2.children) btn.setAttribute("aria-pressed", String(btn.dataset.skin === id));
      for (const wing of all2(".wing")) wing.setAttribute("aria-label", phrase("\u6362\u6210", "Switch to ") + title(at(+wing.dataset.delta)));
      render();
    }
    function choose(id) {
      if (!state || active === id || !live2.contentWindow.setPaper) return;
      const dir = (ids.indexOf(id) - ids.indexOf(active) + ids.length) % ids.length <= 5 ? 1 : -1;
      showSkin(id);
      live2.contentWindow.setPaper(id);
      if (!reduced3.matches) {
        primary.getAnimations().forEach((a) => a.cancel());
        primary.animate([{ opacity: 0.7, transform: "translateX(" + dir * 44 + "px) rotate(" + dir * 3 + "deg) scale(.965)" }, { opacity: 1, transform: "none" }], { duration: 400, easing: "cubic-bezier(.2,.84,.23,1)" });
      }
    }
    function prepare(skins2) {
      palette2 = skins2;
      samples2.replaceChildren(...ids.map((id) => {
        const item = skins2.find((s) => s.id === id);
        const button = document.createElement("button");
        button.dataset.skin = id;
        button.title = item.name;
        button.setAttribute("aria-label", item.name);
        button.style.setProperty("--sample", (item.background || tints[ids.indexOf(id)]).replace(/url\("[^"]*\/skins\/([a-z]+\.webp)"\)/g, 'url("demo/assets/skins/$1")'));
        button.onclick = () => choose(id);
        return button;
      }));
      showSkin(active);
    }
    for (const btn of all2("[data-delta]")) btn.onclick = () => choose(at(+btn.dataset.delta));
    section.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      choose(at(e.key === "ArrowLeft" ? -1 : 1));
      if (samples2.contains(e.target)) samples2.querySelector("[aria-pressed=true]")?.focus({ preventScroll: true });
    });
    let wheelTime = -Infinity, travel = 0, prevTime = 0;
    function wheel(e) {
      if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) return;
      const now = performance.now();
      if (now - prevTime > 180) travel = 0;
      prevTime = now;
      travel += e.deltaX;
      if (now - wheelTime < 450 || Math.abs(travel) < 42) return;
      wheelTime = now;
      choose(at(Math.sign(travel)));
      travel = 0;
    }
    section.addEventListener("wheel", wheel, { passive: true });
    const deck = $3(".sheets");
    let drag2, block = false;
    deck.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      block = false;
      drag2 = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    deck.addEventListener("pointermove", (e) => {
      if (!drag2 || drag2.id !== e.pointerId) return;
      if (Math.abs(e.clientX - drag2.x) > 10) {
        deck.setPointerCapture(e.pointerId);
        block = true;
      }
    });
    deck.addEventListener("pointercancel", () => {
      drag2 = null;
      block = false;
    });
    deck.addEventListener("pointerup", (e) => {
      if (!drag2 || drag2.id !== e.pointerId) return;
      const dx = e.clientX - drag2.x;
      if (Math.abs(dx) > Math.max(34, Math.abs(e.clientY - drag2.y) * 1.4)) choose(at(-Math.sign(dx)));
      drag2 = null;
    });
    deck.addEventListener("click", (e) => {
      if (block && e.detail) {
        block = false;
        e.stopPropagation();
      }
    }, true);
    for (const frame of frames) {
      const local = windowNote.contains(frame), sample = frame.parentElement.classList.contains("wing");
      frame.onload = () => {
        const doc = frame.contentDocument;
        if (local) {
          const close = () => {
            visible(false);
            key.focus({ preventScroll: true });
          };
          doc.querySelector("#dismiss").onclick = close;
          doc.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && !e.defaultPrevented) close();
          });
        }
        if (frame === primary) {
          doc.addEventListener("wheel", wheel, { passive: true });
          const band = doc.querySelector("header");
          let from = null;
          band.onpointerdown = (e) => {
            from = e.clientX;
            band.setPointerCapture(e.pointerId);
          };
          band.onpointercancel = () => {
            from = null;
          };
          band.onpointerup = (e) => {
            if (from !== null && Math.abs(e.clientX - from) > 30) choose(at(Math.sign(from - e.clientX)));
            from = null;
          };
        }
        render();
      };
      frame.srcdoc = '<!doctype html><html lang="' + root2.lang + '"><meta charset="utf-8"><link rel="stylesheet" href="demo/style.css?v=cc7f925f2235"><link rel="stylesheet" href="demo/appearance.css?v=83be4cfff117"><link rel="stylesheet" href="coast-paper.css?v=6d79e52898ce"><body class="solid ' + (sample ? "sample " + (frame.parentElement.classList.contains("next") ? "right" : "left") : local ? "local" : "main") + '"><div class="note-window"><header><strong></strong>' + (local ? '<button id="dismiss" aria-label="' + phrase("\u5173\u95ED\u684C\u9762\u4FBF\u7B7E", "Close desktop note") + '">\xD7</button>' : "<span></span>") + '</header><main id="editor" class="editor-shell"></main></div>' + (sample ? "" : '<script src="' + editorScript + '"><\/script>') + "</body></html>";
    }
    return {
      open: open2,
      prepare,
      sync() {
        if (platform2 !== root2.dataset.platform) chat.reset();
        platform2 = root2.dataset.platform;
      },
      clear() {
        tracking?.off("update", render);
        tracking = null;
        state = null;
        visible(false);
        take.disabled = true;
        for (const frame of frames) frame.contentWindow.resetNote?.();
      },
      update(data) {
        state = data;
        showSkin(data.skin);
        if (!tracking || tracking.isDestroyed) requestAnimationFrame(render);
      }
    };
  }

  // Website/experience/story-player.js
  var $ = (s) => document.querySelector(s);
  var clamp = (x2) => Math.min(1, Math.max(0, x2));
  var step = (x2, a, b) => clamp((x2 - a) / (b - a));
  var ease = (t) => t * t * (3 - 2 * t);
  var ramp = (x2, a, b) => ease(step(x2, a, b));
  var lerp = (a, b, t) => a + (b - a) * t;
  var timeline = [0, 2800, 7100, 1e4, 14800];
  var pages = [
    [phrase("\u7075\u611F", "Ideas"), phrase("\u6D77\u8FB9\u7684\u5149\u5F71", "Coastal light"), phrase("\u6E05\u65E9\u53BB\u62CD\u7801\u5934\u7684\u6E14\u8239\u3002", "Catch the boats at first light."), phrase("\u7ED9\u6C34\u9762\u7684\u5012\u5F71\u7559\u4E00\u5F20\u3002", "Photograph the reflections.")],
    [phrase("\u5DE5\u4F5C", "Work"), phrase("\u5468\u4E94\u6536\u5C3E", "Friday wrap-up"), phrase("\u63D0\u4EA4\u672C\u5468\u7684\u8BBE\u8BA1\u7A3F", "Send the latest designs"), phrase("\u6574\u7406\u8BA8\u8BBA\u8BB0\u5F55", "Review meeting notes")],
    [phrase("\u65E5\u5E38", "Daily"), phrase("\u5468\u516D\uFF0C\u53BB\u6D77\u8FB9\u3002", "Saturday by the sea"), phrase("\u7ED9\u76F8\u673A\u5145\u7535", "Charge the camera"), phrase("\u5E26\u4E0A\u957F\u7126\u955C\u5934", "Pack the telephoto lens"), phrase("\u770B\u770B\u65E5\u51FA\u65F6\u95F4", "Check the sunrise time")]
  ];
  var colors = ["#b58d29", "#bd7647", "#b74760", "#9a78ac", "#87838c", "#438b98", "#758d5d"];
  function createMovie(desk2, win2, ended, rail, ring2) {
    const movie2 = $("#movie"), sheet = $("#sheet"), peek = $("#peek"), fold = $("#fold"), list = $("#fold-list"), pointer = $("#pointer"), bar = $("#transport");
    const body = $(".film-body"), chapters = [...document.querySelectorAll("[data-step]")];
    const pearls = [...document.querySelectorAll(".pearls")];
    for (const group of pearls) group.innerHTML = colors.map((c, i) => '<i class="' + (i === 2 ? "on" : "") + '" style="--dot:' + c + '"></i>').join("");
    let t = 0, start, raf, active = false, playing = false, previous, geo, pausedByVisibility = false;
    function measure() {
      const parent = desk2.getBoundingClientRect(), w = desk2.clientWidth, h = sheet.offsetHeight;
      const top = sheet.offsetTop, left = sheet.offsetLeft - sheet.offsetWidth / 2;
      const coords = (el) => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2 - parent.left, r.top + r.height / 2 - parent.top];
      };
      const dots2 = [...sheet.querySelectorAll(".pearls i")].map((i) => [left + i.offsetLeft + i.offsetWidth / 2, top + 26]);
      const tray2 = coords($("#tray"));
      const edge2 = [...$("#desk .windows-dots").children].map(coords);
      const shift = -Math.min(67, Math.max(2, left - 5));
      const fx = Math.min((w - fold.offsetWidth) / 2, Math.max((fold.offsetWidth - w) / 2, shift * 0.6)), fy = top + h * 0.27;
      const px = Math.max(-(w - peek.clientWidth) / 2 + 2, tray2[0] - w / 2);
      geo = { w, h, top, left, dots: dots2, tray: tray2, edge: edge2, shift, fx, fy, px };
    }
    function transport(state, label2) {
      bar.dataset.state = state;
      bar.setAttribute("aria-label", label2);
      bar.title = label2;
    }
    function content(page) {
      const sample = pages[page];
      let txt = "", typed = t >= 2800 && t < 7050;
      if (page === 2) {
        const heading2 = sample[1].slice(0, Math.floor(step(t, 2920, 3690) * sample[1].length));
        const events = [4270, 5080, 5980];
        txt = "<b>" + heading2 + "</b>";
        if (t >= 3740 && t < 4270) txt += '<div class="raw">' + (t < 3910 ? "[" : t < 4140 ? "[]" : "[]\u3000") + "</div>";
        for (const [i, time] of events.entries()) {
          if (t < time) continue;
          const task = sample[i + 2];
          txt += '<div class="' + (i === 0 && t > 12930 ? "done" : "") + '">' + task.slice(0, Math.floor(step(t, time + 75, time + 730) * task.length)) + "</div>";
        }
      } else txt = "<b>" + sample[1] + "</b>" + sample.slice(2).map((x2) => page ? "<div>" + x2 + "</div>" : "<p>" + x2 + "</p>").join("");
      const key = page + txt + typed;
      if (previous === key) return;
      previous = key;
      body.innerHTML = txt;
      if (typed) body.lastElementChild.classList.add("caret");
      for (const [i, node] of [...sheet.querySelectorAll(".pearls i")].entries()) node.classList.toggle("on", i === page);
      $(".film-head small").textContent = "0" + (page + 1) + "\u3000 " + sample[0];
    }
    function render() {
      if (!geo) measure();
      const { w, h, top, left, dots: dots2, tray: tray2, edge: edge2, shift, fx, fy, px } = geo;
      const os = win2(), index = timeline.findLastIndex((v) => t >= v);
      const a = Math.min(3, index);
      const cue = [os ? phrase("\u6CBF\u7740\u8D34\u8FB9\u5706\u70B9\uFF0C\u627E\u5230\u4ECA\u5929\u7684\u4FBF\u7B7E\u3002", "Hover over the dots to find today\u2019s note.") : phrase("\u505C\u5728\u83DC\u5355\u680F\u56FE\u6807\u4E0A\uFF0C\u5148\u770B\u4E00\u773C\u3002", "Hover over the menu bar icon for a peek."), t >= 3700 ? phrase("\u8F93\u5165 [] \u548C\u7A7A\u683C\uFF0C\u968F\u624B\u5217\u4E2A\u5F85\u529E\u3002", "Type [] and a space to start a task.") : phrase("\u60F3\u5230\u4EC0\u4E48\uFF0C\u5C31\u8BB0\u4EC0\u4E48\u3002", "Catch a thought while it\u2019s fresh."), os ? phrase("\u628A\u5706\u70B9\u62D6\u5230\u624B\u8FB9\uFF0C\u70B9\u4E00\u4E0B\u5207\u9875\u3002", "Drag the dots closer. Click to switch notes.") : phrase("\u6ED1\u8FC7\u4E03\u9897\u5706\u70B9\uFF0C\u9884\u89C8\u4E0D\u540C\u7684\u9875\u3002", "Glide over the seven dots to preview each note."), t < 11450 ? phrase("\u62D6\u5230\u624B\u8FB9\uFF0C\u53CC\u51FB\u9876\u90E8\u6298\u6210\u5C0F\u6761\u3002", "Drag it closer. Double-click the top to fold it.") : phrase("\u60AC\u505C\u5C31\u80FD\u52FE\u9009\uFF0C\u4E0D\u7528\u5C55\u5F00\u4FBF\u7B7E\u3002", "Hover to check off a task while folded.")][a];
      if ($("#caption").textContent !== cue) $("#caption").textContent = cue;
      chapters.forEach((btn) => {
        const i = Number(btn.dataset.step);
        const current = i === a;
        if (btn.getAttribute("aria-current") !== String(current)) btn.setAttribute("aria-current", current);
        btn.style.setProperty("--fill", step(t, timeline[i], timeline[i + 1]));
      });
      const moving = os ? ring2.movie(t) : null;
      const spot = os ? t >= 8930 && t < 9540 ? 0 : 2 : t < 7550 ? 2 : t < 8190 ? 0 : t < 8870 ? 1 : 2;
      content(spot);
      const emerge = ramp(t, 1840, 2470), detach = ramp(t, 10270, 10970);
      const squeeze = ramp(t, 11260, 11660) - ramp(t, 14e3, 14540);
      const slide = detach - ramp(t, 14e3, 14540);
      const floatY = slide * 25 + squeeze * (fy - top - h / 2 - 2);
      const initial = os ? [w - 24, top + h / 2 - 28] : tray2;
      const pull = 1 - emerge;
      const insetX = Math.max(0, (sheet.offsetWidth - fold.offsetWidth) / 2) * squeeze;
      const insetY = (h - 46) * squeeze / 2;
      sheet.style.clipPath = squeeze ? "inset(" + insetY + "px " + insetX + "px round 16px)" : "none";
      const tx = shift * slide + (fx - shift) * squeeze + pull * (initial[0] - sheet.offsetLeft);
      const ty = floatY + pull * (initial[1] - top - h / 2);
      sheet.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + (1 - pull * 0.7) + ")";
      sheet.style.opacity = clamp(emerge * 2) * (1 - step(squeeze, 0.76, 1));
      peek.style.opacity = os ? 0 : ramp(t, 700, 995) * (1 - ramp(t, 1790, 2060));
      peek.style.transform = "translateX(" + px + "px) scale(" + (0.87 + 0.13 * ramp(t, 680, 1e3)) + ")";
      if (os) rail.movie(t);
      $("#tray").classList.toggle("pointed", t > 560 && t < 1910 && !os);
      fold.style.top = fy + "px";
      fold.style.transform = "translateX(" + fx + "px)";
      fold.style.opacity = step(squeeze, 0.72, 0.95);
      list.style.top = fy + 51 + "px";
      const shown = ramp(t, 11900, 12120) - ramp(t, 13490, 13760);
      list.style.opacity = shown;
      list.style.transform = "translateX(" + fx + "px) scaleY(" + (0.86 + 0.14 * shown) + ")";
      $("#fold-list div").classList.toggle("done", t > 12930);
      $("#fold small").textContent = t > 12930 ? phrase("2 \u9879", "2 left") : phrase("3 \u9879", "3 left");
      const grip = [left + Math.max(73, sheet.offsetWidth * 0.24), top + 25];
      const center = [w / 2 + fx, fy + 22];
      const first = os && edge2.length === 7 ? [[490, ...edge2[0]], [760, ...edge2[0]], [960, ...edge2[1]], [1190, ...edge2[1]], [1390, ...edge2[2]], [1820, ...edge2[2]]] : [[560, ...tray2], [1040, ...tray2], [1490, w / 2 + px, top + 61], [1810, w / 2 + px, top + 61]];
      const switching = os ? [[7470, w - 7, h / 2], [8500, w - 7, h * 0.31], [8600, w - 7, h * 0.31 - 54], [8930, w - 7, h * 0.31 - 54], [9530, ...dots2[2]], [9750, ...dots2[2]]] : [[7590, ...dots2[0]], [8020, ...dots2[0]], [8260, ...dots2[1]], [8650, ...dots2[1]], [8950, ...dots2[2]], [9680, ...dots2[2]]];
      const path = [
        [0, w * 0.76, h * 0.46],
        ...first,
        [2520, left + 64, top + 108],
        [2950, left + 64, top + 108],
        [3710, w * 0.71, top + 190],
        [6960, w * 0.71, top + 190],
        ...switching,
        [10270, ...grip],
        [10970, grip[0] + shift, grip[1] + 25],
        [11280, grip[0] + shift, grip[1] + 25],
        [11650, ...center],
        [12100, ...center],
        [12780, w / 2 + fx - list.offsetWidth / 2 + 25, fy + 101],
        [13210, w / 2 + fx - list.offsetWidth / 2 + 25, fy + 101],
        [13800, w / 2 + fx + fold.offsetWidth / 2 - 26, fy + 21],
        [14050, w / 2 + fx + fold.offsetWidth / 2 - 26, fy + 21],
        [14810, w * 0.79, top + 110]
      ];
      const dest = path.findIndex((p) => p[0] > t);
      const from = path[dest - 1], to = path[dest];
      if (!from || !to) return;
      const pos = ramp(t, from[0], to[0]);
      const click = [1790, 2650, ...os ? [7470, 8930, 9530] : [], 10270, 11050, 11230, 12900, 13990].findLast((n) => t >= n) ?? -1e3;
      const pulse = step(t, click, click + 290);
      const [pxNow, pyNow] = os && t >= 7470 && t < 8500 ? moving : [lerp(from[1], to[1], pos), lerp(from[2], to[2], pos)];
      pointer.style.transform = "translate(" + (pxNow - 2) + "px," + (pyNow - 2) + "px) scale(" + (1 - 0.13 * Math.sin(Math.PI * pulse)) + ")";
      pointer.style.opacity = (1 - ramp(t, 14060, 14530)) * (1 - 0.75 * (ramp(t, 3580, 3800) - ramp(t, 6840, 7110)));
      pointer.lastElementChild.style.opacity = 1 - pulse;
      pointer.lastElementChild.style.transform = "scale(" + (0.25 + pulse) + ")";
    }
    function tick(now) {
      t = Math.max(0, now - start);
      if (t >= timeline.at(-1)) return finish2(true);
      render();
      raf = requestAnimationFrame(tick);
    }
    function play(index) {
      cancelAnimationFrame(raf);
      if (!active || index !== void 0) {
        t = timeline[index ?? 0];
        rail.clear();
        ring2.reset();
      }
      active = playing = true;
      pausedByVisibility = false;
      movie2.hidden = false;
      desk2.classList.add("showing");
      measure();
      render();
      start = performance.now() - t;
      transport("play", phrase("\u6682\u505C\u6F14\u793A", "Pause demo"));
      raf = requestAnimationFrame(tick);
    }
    function pause() {
      cancelAnimationFrame(raf);
      playing = false;
      transport("pause", phrase("\u7EE7\u7EED\u6F14\u793A", "Resume demo"));
    }
    function finish2(complete = false) {
      if (!active) return;
      pause();
      held = false;
      active = false;
      pausedByVisibility = false;
      movie2.hidden = true;
      desk2.classList.remove("showing");
      $("#tray").classList.remove("pointed");
      ring2.endMovie();
      rail.clear();
      for (const btn of chapters) {
        btn.setAttribute("aria-current", "false");
        btn.style.setProperty("--fill", complete ? 1 : 0);
      }
      transport("idle", phrase("\u91CD\u64AD\u6F14\u793A", "Replay demo"));
      ended();
    }
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && playing) {
        pausedByVisibility = true;
        pause();
      } else if (!document.hidden && pausedByVisibility) play();
    });
    bar.onclick = () => playing ? pause() : play();
    chapters.forEach((btn) => btn.onclick = () => play(Number(btn.dataset.step)));
    let held = false;
    return {
      get active() {
        return active;
      },
      hold() {
        if (playing) {
          held = true;
          pause();
        }
      },
      resume() {
        if (held && active) {
          held = false;
          play();
        }
      },
      finish: finish2,
      play,
      resize() {
        if (active) {
          ring2.resize();
          measure();
          render();
        }
      }
    };
  }

  // Website/experience/scene.js
  var $2 = (s) => document.querySelector(s);
  var all = (s) => [...document.querySelectorAll(s)];
  var stage = $2("#stage");
  var root = document.documentElement;
  var desk = $2("#desk");
  var panel = $2("#panel");
  var live = $2("#live-demo");
  var tray = $2("#tray");
  var reduced2 = matchMedia("(prefers-reduced-motion:reduce)");
  var compact = matchMedia("(max-width:780px)");
  var url = new URLSearchParams(location.search);
  var english = root.lang === "en";
  var demoSource = (english ? "demo/en.html?v=71ed51782bff&en&" : "demo/index.html?v=35083a45e359&") + "desktop&showcase&skin=sea";
  var platform = url.get("platform") || (/^win/i.test(navigator.userAgentData?.platform || navigator.platform) ? "windows" : "mac");
  var cacheKey = "jot-trial:" + new URL(".", location.href).pathname;
  var returning;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    sessionStorage.removeItem(cacheKey);
    const nav = performance.getEntriesByType("navigation")[0]?.type;
    if (cached && nav !== "reload" && (nav === "back_forward" || url.has("resume") || document.referrer.startsWith(new URL(".", location.href).href))) {
      const prior = JSON.parse(cached);
      if (Date.now() - prior.time < 18e5) {
        returning = prior;
        window.resumeJot = prior.trial;
        if (nav === "back_forward") platform = prior.platform;
      }
    }
  } catch {
  }
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
      try {
        sessionStorage.removeItem(cacheKey);
      } catch {
      }
    }
  });
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !e.target.closest("a[data-page]")) return;
    try {
      const trial = live.contentWindow.currentTrial?.();
      if (trial) sessionStorage.setItem(cacheKey, JSON.stringify({ trial, platform, skin, time: Date.now() }));
    } catch {
    }
  });
  var win = () => platform === "windows";
  var send = (type, extra = {}) => live.contentWindow.postMessage({ type, ...extra }, location.protocol === "file:" ? "*" : location.origin);
  var app = (s) => live.contentDocument?.querySelector(s);
  var scene = "editor";
  var board = false;
  var valid = false;
  var autoplay = !url.has("tour") && !returning && !location.hash && !reduced2.matches;
  var edgeEnabled = true;
  var x = 0;
  var y = 0;
  var drag;
  var edgeTimer;
  var edge = setupEdge($2("#desk .windows-dots"), open, finish);
  var skin = returning?.skin || "strawberry";
  var palette = [];
  var paintChoices;
  var placement = createPlacement(desk, panel, win, (floating) => send("jot-mode", { floating }), app);
  var ring = setupRing(desk, edge, finish, () => skin, placement.follow);
  var movie = createMovie(desk, win, () => legend(), edge, ring);
  var labels = {
    editor: phrase("\u4E00\u9875\u8BB0\u7075\u611F\uFF0C\u4E00\u9875\u5217\u5F85\u529E\u3002\u70B9\u5F69\u8272\u5706\u70B9\u6362\u9875\u3002", "A note for ideas, another for tasks. Click a dot to switch."),
    strip: phrase("\u505C\u5728\u5C0F\u6761\u4E0A\u52FE\u6389\u5F85\u529E\uFF0C\u70B9\u5706\u70B9\u6216\u653E\u5927\u6309\u94AE\u7EE7\u7EED\u5199\u3002", "Hover to check off tasks. Click a dot or expand to keep writing."),
    archive: phrase("\u786E\u8BA4\u5F52\u6863\uFF0C\u539F\u6765\u7684\u5185\u5BB9\u5C31\u6536\u8FDB\u4E86\u300C\u5386\u53F2\u4E0E\u5F52\u6863\u300D\u3002", "Confirm to move this page to History & archive."),
    search: phrase("\u8F93\u5165\u300C\u6D77\u300D\uFF0C\u627E\u627E\u5199\u8FC7\u7684\u5468\u672B\u8BA1\u5212\u3002", "Search for \u201Csea\u201D to find your weekend plans."),
    theme: phrase("\u6ED1\u8FC7\u7EB8\u6837\u8BD5\u8272\uFF0C\u70B9\u51FB\u9009\u5B9A\u3002\u5199\u4E0B\u7684\u5185\u5BB9\u4F1A\u4FDD\u7559\u3002", "Hover to preview a paper, then click to keep it."),
    menu: phrase("\u6ED1\u8FC7\u5706\u70B9\u6216\u6EDA\u8F6E\u7FFB\u9875\uFF0C\u70B9\u51FB\u6458\u8981\u7EE7\u7EED\u5199\u3002", "Hover over a dot or scroll to browse. Click a preview to write."),
    widget: phrase("\u70B9\u5706\u70B9\u9009\u9875\uFF0C\u52FE\u6389\u4E00\u9879\u5F85\u529E\uFF0C\u518D\u56DE\u4FBF\u7B7E\u770B\u770B\u3002", "Pick a note, check off a task and return to see the change."),
    edge: phrase("\u62D6\u52A8\u5706\u70B9\uFF0C\u4FBF\u7B7E\u4F1A\u8DDF\u7740\u8D70\u3002\u677E\u624B\u5C31\u80FD\u8D34\u5230\u5DE6\u3001\u4E0A\u6216\u53F3\u8FB9\u3002", "Drag the dots and the note follows. Dock on the left, top or right."),
    tray: phrase("\u70B9\u51FB\u4EFB\u52A1\u680F\u56FE\u6807\u6253\u5F00\u4FBF\u7B7E\uFF0C\u53F3\u952E\u53EF\u4EE5\u5F00\u5173\u8D34\u8FB9\u6D6E\u7A97\u3002", "Click the tray icon to open Jot. Right-click to toggle the edge bar."),
    help: phrase("\u770B\u770B\u8FD9\u4E2A\u7CFB\u7EDF\u91CC\u6709\u54EA\u4E9B\u987A\u624B\u7684\u5FEB\u6377\u952E\u3002", "Explore shortcuts for your platform."),
    format: phrase("\u9009\u4E2D\u6587\u5B57\u6539\u683C\u5F0F\uFF0C\u4E5F\u53EF\u4EE5\u5728\u884C\u9996\u8F93\u5165 / \u3002", "Select text to format it or type / on a new line."),
    guide: phrase("\u8DDF\u7740\u4FBF\u7B7E\u91CC\u7684\u5F15\u5BFC\u8D70\u4E00\u904D\u3002", "Follow the tour inside the note."),
    history: phrase("\u5728\u8FD9\u91CC\u627E\u56DE\u5F52\u6863\u548C\u5F53\u524D\u9875\u7684\u5386\u53F2\u7248\u672C\u3002", "Find archived notes and earlier versions of this page."),
    settings: phrase("\u6362\u4E2A\u5B57\u53F7\u6216\u5B57\u4F53\uFF0C\u770B\u770B\u54EA\u79CD\u66F4\u987A\u624B\u3002", "Try another font or change the text size."),
    closed: phrase("\u70B9\u51FB Jot \u56FE\u6807\uFF0C\u56DE\u5230\u521A\u624D\u7684\u4FBF\u7B7E\u3002", "Click the Jot icon to return to your note.")
  };
  var samples = all("#ring-options button");
  function syncSamples() {
    for (const sample of samples) sample.setAttribute("aria-pressed", String(sample.dataset.skin === skin));
  }
  for (const sample of samples) sample.onclick = () => {
    skin = sample.dataset.skin;
    syncSamples();
    paintChoices?.(skin, palette);
    ring.preview();
  };
  function legend() {
    const options = win() && board && scene === "ring" && !movie.active;
    $2("#ring-options").hidden = !options;
    $2("#caption").hidden = options;
    if (movie.active || options || !valid) return;
    const text = ["editor", "ring"].includes(scene) && !board ? phrase("\u76F4\u63A5\u5728\u4FBF\u7B7E\u91CC\u8BD5\u5199\uFF0C\u5237\u65B0\u7F51\u9875\u540E\u6E05\u7A7A\u3002", "Type in the note. Reloading clears your trial.") : labels[scene];
    if ($2("#caption").textContent !== text) $2("#caption").textContent = text;
  }
  function mark(next) {
    scene = next;
    for (const btn of all("[data-use]")) btn.setAttribute("aria-pressed", String(btn.dataset.use === next));
    legend();
  }
  function finish() {
    autoplay = false;
    movie.finish();
    ring.stopPreview();
    clearTimeout(edgeTimer);
    if (edgeTimer) {
      edge.clear();
      edgeTimer = null;
    }
  }
  function reveal(open2) {
    quick.hide();
    $2("#widget").hidden = true;
    $2("#tray-menu").hidden = true;
    panel.classList.toggle("closed", !open2);
    panel.inert = !open2;
    tray.setAttribute("aria-expanded", String(open2));
    $2(".reopen").hidden = open2;
  }
  function open(index, nearTray = false) {
    placement.open(nearTray);
    finish();
    closePanels();
    reveal(true);
    mark("editor");
    send("jot-demo-open", { index });
  }
  function move(left, top) {
    const margin = (desk.clientWidth - panel.offsetWidth) / 2;
    const inset = win() && compact.matches ? 15 : 0;
    const edge2 = win() && edgeEnabled ? 30 : 0;
    x = Math.max(-margin + inset, Math.min(left, margin + inset - edge2));
    y = Math.min(Math.max(win() ? 0 : -2, top), win() ? 6 : board && !compact.matches ? 12 : 24);
    panel.style.transform = "translate(" + x + "px," + y + "px)";
    const float = !!(x || y);
    if (float !== panel.classList.contains("floating")) {
      panel.classList.toggle("floating", float);
      send("jot-mode", { floating: float });
    }
  }
  var toggle = (data) => send("jot-widget-toggle", data);
  var quick = setupQuickPanels(desk, {
    open,
    toggle,
    reposition: (a, b) => placement.full() ? placement.relocate(a, b) : move(a, b),
    interact: finish,
    present(mode) {
      $2(".reopen").hidden = true;
      send("jot-quick-panel", { mode });
      mark(mode);
    },
    dismiss() {
      reveal(false);
      mark("closed");
    }
  });
  var widget = setupWidget(open, toggle);
  var paper = createCoast(live, send);
  var exampleWidget = setupWidget(visitPage, toggle, "example-");
  var exampleEdge = setupEdge($2("#edge-demo .windows-dots"), visitPage);
  var albumRail = setupRing($2("#worktop"), exampleEdge, () => {
  }, () => skin);
  function visitPage(index) {
    paper.open(index);
  }
  function closePanels() {
    if (!valid) return;
    const doc = live.contentDocument;
    for (let i = 0; i < 5; i++) {
      const dlg = doc.querySelector("dialog[open]");
      if (dlg) {
        dlg.close();
        continue;
      }
      if (!doc.querySelector(".popover:not([hidden]),.content-pane:not([hidden]),#guide:not([hidden])")) break;
      doc.dispatchEvent(new live.contentWindow.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    }
  }
  function pick(name) {
    if (scene === "tray" && name === "editor") {
      open(void 0, true);
      return;
    }
    finish();
    closePanels();
    reveal(true);
    mark(name);
    if (placement.full()) placement.refresh();
    else move(0, 0);
    const click = (id) => app("#" + id)?.click();
    if (name === "ring") {
      if (!edgeEnabled) setEdge(true);
      syncSamples();
      ring.preview();
      return;
    }
    if (name === "edge") {
      if (!edgeEnabled) setEdge(true);
      if (!reduced2.matches) {
        const idx = Array.from(desk.querySelectorAll(".windows-dots button")).findIndex((el) => el.getAttribute("aria-pressed") === "true");
        edge.point(idx < 0 ? 2 : idx);
        edgeTimer = setTimeout(() => {
          edge.point(-1);
          edgeTimer = null;
        }, 960);
      }
      return;
    }
    if (name === "editor") return;
    if (name === "strip") {
      click("collapse-note");
      return;
    }
    if (name === "archive") {
      if (app("#turn-page")?.hidden) {
        mark("history");
        click("history-button");
      } else click("turn-page");
      return;
    }
    if (["menu", "tray", "widget"].includes(name)) {
      reveal(false);
      $2(".reopen").hidden = true;
      if (name === "menu") quick.show("menu", -100);
      if (name === "widget") {
        $2("#widget").hidden = false;
        const idx = all("#desk .windows-dots button").findIndex((el) => el.getAttribute("aria-pressed") === "true");
        $2("#widget-pages").children[idx]?.click();
      }
      if (name === "tray") $2("#tray-menu").hidden = false;
      return;
    }
    const ids = { theme: "skins-button", history: "history-button", guide: "guide-replay" };
    click(ids[name] || name + "-button");
  }
  function setEdge(on) {
    placement.edge(on);
    edgeEnabled = on;
    edge.clear();
    $2("#desk .paper-rail").hidden = !on;
    $2("#edge-toggle").setAttribute("aria-pressed", String(on));
  }
  function selectPlatform(value) {
    finish();
    edge.clear();
    exampleEdge.clear();
    placement.reset();
    albumRail.reset();
    const swap = { menu: "tray", tray: "menu", widget: "edge", edge: "widget", ring: "editor" };
    platform = value === "windows" ? "windows" : "mac";
    root.dataset.platform = platform;
    layout();
    ring.resize();
    $2(".try").classList.toggle("button", win() && !$2(".actions a.win-only"));
    for (const button of all("[data-os]")) button.setAttribute("aria-pressed", String(button.dataset.os === platform));
    for (const a of all("[data-page]")) {
      const link = new URL(a.href);
      link.searchParams.set("platform", platform);
      if (a.id === "language") link.hash = location.hash;
      if (["#installation", "#windows-installation"].includes(link.hash)) link.hash = win() ? "windows-installation" : "installation";
      a.setAttribute("href", link.pathname.split("/").pop() + link.search + link.hash);
    }
    send("jot-platform", { windows: win() });
    paper.sync();
    if (swap[scene]) pick(swap[scene]);
    else {
      if (placement.full()) placement.refresh();
      else move(0, 0);
      mark(scene);
    }
  }
  for (const btn of all("[data-os]")) btn.onclick = () => {
    if (btn.dataset.os === platform) return;
    const restart = movie.active && !board;
    selectPlatform(btn.dataset.os);
    const target = new URL(location.href);
    target.searchParams.set("platform", platform);
    history.replaceState(history.state, "", target);
    if (restart) movie.play();
  };
  function updateAppearance() {
    paper.sync();
  }
  $2("#mode").onclick = () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    updateAppearance();
  };
  for (const b of all("[data-use]")) b.onclick = () => pick(b.dataset.use);
  var journey = $2("#journey");
  var demo = $2("#demo");
  function boardTop() {
    return journey.offsetTop + demo.offsetTop;
  }
  var shotFrame = 0;
  var previewPending = url.get("tour") === "1";
  function stopShot() {
    previewPending = false;
    clearTimeout(shotFrame);
    shotFrame = 0;
  }
  for (const ev of ["wheel", "touchstart", "keydown", "pointerdown", "pagehide"]) addEventListener(ev, stopShot, { passive: true, capture: true });
  function travelTo(top, preview = false) {
    stopShot();
    if (reduced2.matches || compact.matches || scrollY > boardTop() + 20) {
      if (!preview) scrollTo({ top, behavior: reduced2.matches ? "instant" : "smooth" });
      return;
    }
    const glide = () => {
      shotFrame = 0;
      scrollTo({ top, behavior: "smooth" });
    };
    if (preview) shotFrame = setTimeout(glide, 1050);
    else glide();
  }
  function toBoard() {
    travelTo(boardTop());
  }
  function clearSection() {
    if (location.hash) {
      history.replaceState(history.state, "", location.href.split("#")[0]);
      syncHash();
    }
  }
  for (const b of all("[data-go],[data-try]")) b.onclick = () => {
    if (!movie.active || compact.matches) finish();
    clearSection();
    const target = b.dataset.go || b.dataset.try;
    if (target !== "resume" && (target !== "editor" || panel.inert || b.closest("#shortcuts"))) pick(target);
    toBoard();
  };
  $2(".go-back").onclick = () => {
    clearSection();
    travelTo(0);
  };
  $2(".reopen").onclick = () => open();
  tray.onclick = () => {
    finish();
    if (panel.inert) open(void 0, win());
    else {
      reveal(false);
      mark("closed");
    }
  };
  tray.onpointerenter = (e) => {
    if (!win() && !movie.active && scene === "closed" && e.pointerType !== "touch") quick.hover();
  };
  tray.onpointerleave = quick.away;
  tray.oncontextmenu = (e) => {
    if (win()) {
      e.preventDefault();
      pick("tray");
    }
  };
  $2("#edge-toggle").onclick = () => setEdge(!edgeEnabled);
  desk.addEventListener("click", (e) => {
    if (placement.full() && e.target === desk) {
      if (scene === "tray") {
        reveal(false);
        mark("closed");
        return;
      }
      if (!panel.inert && app("#pin-button")?.ariaPressed !== "true" && !app("dialog[open]")) {
        closePanels();
        reveal(false);
        mark("closed");
      }
    }
    if (scene === "strip" && e.target.closest(".quick-head") && e.pointerType === "touch" && !e.target.closest("button")) {
      const summary = desk.querySelector(".quick-summary");
      summary.hidden = !summary.hidden;
    }
  });
  $2("#reset").onclick = () => $2("#confirm").showModal();
  $2("#confirm").onclose = () => {
    if ($2("#confirm").returnValue !== "reset") return;
    $2("#confirm").returnValue = "";
    paper.clear();
    finish();
    skin = "strawberry";
    paintChoices = null;
    valid = false;
    reveal(true);
    mark("editor");
    placement.reset();
    ring.reset();
    if (!placement.full()) move(0, 0);
    setEdge(true);
    loadEditor();
  };
  function boardKeys(e) {
    if (!placement.full() || e.repeat || e.metaKey || e.shiftKey || !e.ctrlKey || !e.altKey || $2("#confirm").open) return;
    if (e.code !== (win() ? "KeyJ" : "Space")) return;
    const box = desk.getBoundingClientRect();
    if (box.top > innerHeight / 3 || box.bottom < innerHeight * 2 / 3) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    finish();
    if (panel.inert) open();
    else if (!app("dialog[open]")) {
      closePanels();
      reveal(false);
      mark("closed");
    }
  }
  document.addEventListener("keydown", boardKeys, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      finish();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest("#desk")) finish();
  }, true);
  window.addEventListener("message", (e) => {
    if (e.source !== live.contentWindow || e.origin !== location.origin || !e.data) return;
    const { type, index, left, top } = e.data;
    if (type === "jot-demo-ready" && !paintChoices) {
      paper.prepare(e.data.skins);
      paintChoices = railSettings(live.contentDocument, (value) => {
        skin = value;
        syncSamples();
      });
      paintChoices(skin, palette);
      send("jot-platform", { windows: win() });
      send("jot-appearance", { dark: false });
      const style = live.contentDocument.createElement("style");
      style.textContent = "#search-panel .search-body{overscroll-behavior-y:auto}";
      live.contentDocument.head.append(style);
      live.contentDocument.addEventListener("pointerdown", () => {
        finish();
      }, true);
      live.contentWindow.addEventListener("keydown", boardKeys, true);
      live.contentDocument.addEventListener("keydown", () => {
        finish();
      }, true);
      const watch = () => {
        const paper2 = getComputedStyleForNote();
        if (paper2) panel.style.setProperty("--paper", paper2);
        if (!valid || panel.inert) return;
        const current = ["skins", "format", "help-panel", "history-panel", "search-panel", "settings", "guide", "turn-dialog"].find((id) => {
          const el = app("#" + id);
          return el && el.getClientRects().length;
        });
        if (current) mark({ skins: "theme", "turn-dialog": "archive" }[current] || current.replace("-panel", ""));
        else if (!["editor", "edge", "ring"].includes(scene)) mark("editor");
      };
      new MutationObserver(watch).observe(live.contentDocument.body, { subtree: true, attributes: true, attributeFilter: ["hidden", "open", "data-skin"] });
    }
    if (type === "jot-preview") {
      quick.update(e.data);
      widget(e.data);
      edge.update(e.data);
      ring.update(e.data.pages);
      albumRail.update(e.data.pages);
      const colors2 = e.data.pages.map((page) => page.color);
      if (colors2.join() !== palette.join()) {
        palette = colors2;
        paintChoices?.(skin, palette);
      }
      exampleWidget(e.data);
      exampleEdge.update(e.data);
      paper.update(e.data);
      if (!valid && paintChoices) {
        valid = true;
        if (autoplay && !board && scrollY < 10) movie.play();
        autoplay = false;
        legend();
        panel.removeAttribute("aria-busy");
      }
      if (previewPending && scrollY < 2) travelTo(boardTop(), true);
    }
    if (type === "jot-interact") finish();
    if (type === "jot-demo-hidden") {
      finish();
      reveal(false);
      mark("closed");
    }
    if (type === "jot-fold") {
      finish();
      reveal(false);
      quick.show("strip", ...placement.strip());
    }
    if (placement.full() && ["jot-toggle", "jot-start", "jot-move", "jot-end"].includes(type)) {
      if (type === "jot-toggle") {
        finish();
        placement.toggle();
      }
      if (type === "jot-start") {
        finish();
        placement.start(left, top);
      }
      if (type === "jot-move") placement.move(left, top);
      if (type === "jot-end") placement.end();
      return;
    }
    if (type === "jot-toggle") {
      finish();
      if (x || y) move(0, 0);
      else move(-desk.clientWidth * 0.18, 20);
    }
    if (type === "jot-start") {
      finish();
      drag = { left: left - x, top: top - y };
      panel.classList.add("dragging");
    }
    if (type === "jot-move" && drag) move(left - drag.left, top - drag.top);
    if (type === "jot-end") {
      drag = null;
      panel.classList.remove("dragging");
      if (Math.abs(x) < 17 && y < 14) move(0, 0);
    }
  });
  function getComputedStyleForNote() {
    return live.contentWindow.getComputedStyle(live.contentDocument.body).getPropertyValue("--paper");
  }
  var clamp2 = (v) => Math.min(1, Math.max(0, v));
  var ease2 = (v) => v * v * (3 - 2 * v);
  var mix = (a, b, t) => a + (b - a) * t;
  var frameSwitch = $2("#frame-toggle");
  var framed = url.get("frame") !== "off";
  frameSwitch.ariaChecked = String(framed);
  frameSwitch.onclick = () => {
    framed = !framed;
    frameSwitch.ariaChecked = String(framed);
    ring.stopPreview();
    layout();
  };
  var motion = desktopMotion({
    stage,
    desk,
    panel,
    placement,
    win,
    ring,
    heroOffset: () => ({ x, y }),
    film: movie,
    change(next) {
      board = next;
      legend();
    }
  });
  var mobileMode;
  var origin = 0;
  var distance = 1;
  var queued = false;
  function updateScroll() {
    if (mobileMode) {
      mobileLayout();
      return;
    }
    const raw = clamp2((scrollY - origin) / distance);
    if (raw > 0) autoplay = false;
    motion.draw(reduced2.matches ? Number(raw > 0.5) : raw);
  }
  function layout() {
    const mobile = compact.matches;
    if (mobile && mobileMode !== true) motion.clear();
    mobileMode = mobile;
    origin = journey.offsetTop;
    distance = Math.max(1, boardTop() - origin);
    if (!mobile) motion.measure(framed);
    updateScroll();
  }
  function mobileLayout() {
    const h = stage.clientHeight, w = stage.clientWidth, width = $2("#top").offsetWidth;
    const note = parseFloat(getComputedStyle($2("#sheet")).height);
    const raw = clamp2((scrollY - origin) / distance);
    if (raw > 0.04 && movie.active) finish();
    const progress = reduced2.matches ? Number(raw > 0.48) : ease2(clamp2(raw / 0.91));
    stage.classList.remove("framed");
    const head = Math.min(87, h * 0.095), foot = Math.min(78, h * 0.086);
    const rim = Math.max(14, Math.min(42, w * 0.024));
    const deskY = Math.max(239, h * 0.365);
    const scenes = $2(".scenes");
    const finalY = scenes.offsetTop + scenes.offsetHeight + (h <= 700 ? 8 : Math.max(10, h * 0.019));
    const first = 1 - ease2(clamp2(progress * 2.15)), second = ease2(clamp2((progress - 0.24) * 1.45));
    const styles = {
      "--gain": progress,
      "--rim": rim + "px",
      "--boardTop": head + "px",
      "--boardBottom": foot + "px",
      "--displayH": mix(note + 60, h - head - foot, progress) + "px",
      "--first": first,
      "--second": second,
      "--center": w * 0.5 + "px",
      "--switchX": w * 0.5 + "px",
      "--deskY": mix(deskY, finalY, progress) + "px",
      "--switchY": mix(deskY - 45, h * 0.079, progress) + "px",
      "--deskW": mix(Math.min(width * 0.984, 540), Math.min(width * 0.953, 550), progress) + "px"
    };
    for (const [key, value] of Object.entries(styles)) stage.style.setProperty(key, value);
    if (board && progress <= 0.48) ring.stopPreview();
    board = progress > 0.48;
    stage.classList.toggle("on-board", board);
    $2("#board").inert = !board;
    for (const id of ["#top", "#intro", "#chapters"]) $2(id).inert = board;
    legend();
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      updateScroll();
    });
  }
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", () => {
    layout();
    if (!placement.full()) move(x, y);
    movie.resize();
  });
  reduced2.onchange = () => {
    stopShot();
    finish();
    layout();
  };
  var legacy = { "#questions": "faq", "#window-motion": "demo", "#shortcuts": "features" };
  function syncHash() {
    const link = new URL($2("#language").href);
    link.hash = location.hash;
    $2("#language").setAttribute("href", link.pathname.split("/").pop() + link.search + link.hash);
    if (legacy[location.hash]) document.getElementById(legacy[location.hash])?.scrollIntoView({ behavior: "instant" });
  }
  window.addEventListener("hashchange", syncHash);
  var auto = autoplay;
  selectPlatform(platform);
  autoplay = auto;
  syncHash();
  stage.classList.add("positioned");
  function loadEditor() {
    panel.setAttribute("aria-busy", "true");
    live.src = demoSource;
  }
  loadEditor();
  for (let i = 0; i < 53; i++) {
    const dot = document.createElement("i");
    dot.style.cssText = "left:" + i * 47.39 % 100 + "%;top:" + i * 83.52 % 98 + "%;opacity:" + (i % 5 * 0.1 + 0.16);
    $2("#stars").append(dot);
  }
  for (const [left, top] of [[8, 76], [41, 17], [90, 74], [47, 67], [16, 13]]) {
    $2("#stars").insertAdjacentHTML("beforeend", '<svg style="top:' + top + "%;left:" + left + '%"><use href="#sparkle"/></svg>');
  }
})();
