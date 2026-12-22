(() => {
  // Website/install-guide.js
  function setupInstallGuides() {
    let timer, active;
    function stop() {
      clearTimeout(timer);
      active?.setAttribute("aria-pressed", "false");
      active = null;
    }
    for (const guide of document.querySelectorAll(".install-guide")) {
      let show = function(index) {
        if (index === steps.length) {
          stop();
          return;
        }
        steps.forEach((button, i) => {
          button.setAttribute("aria-pressed", String(i === index));
          frames[i].hidden = i !== index;
        });
        const { highlight, count } = paths[index];
        if (count) {
          let explain = function(i) {
            highlight(i);
            if (i + 1 < count) timer = setTimeout(() => explain(i + 1), 3e3);
            else if (active) timer = setTimeout(() => show(index + 1), 4e3);
          };
          if (!active && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) highlight(0);
          else explain(0);
        } else if (active) {
          timer = setTimeout(() => show(index + 1), 4500);
        }
        for (const animation of frames[index].getAnimations?.({ subtree: true }) || []) animation.currentTime = 0;
      };
      const play = guide.querySelector(".guide-play");
      const steps = [...guide.querySelectorAll(".guide-steps button")];
      const frames = steps.map((button) => document.getElementById(button.getAttribute("aria-controls")));
      const paths = frames.map((frame) => {
        const points = frame.querySelectorAll(".settings-path button");
        const highlights = frame.querySelectorAll(".settings-focus");
        function highlight(index) {
          frame.dataset.point = String(index + 1);
          points.forEach((point, i) => {
            point.setAttribute("aria-pressed", String(i === index));
            highlights[i].hidden = i !== index;
          });
        }
        points.forEach((point, index) => {
          point.onclick = () => {
            stop();
            highlight(index);
          };
        });
        return { highlight, count: points.length };
      });
      steps.forEach((button, index) => {
        button.onclick = () => {
          stop();
          show(index);
        };
        if (button.parentElement.id && location.hash === "#" + button.parentElement.id) show(index);
      });
      play.hidden = false;
      play.onclick = () => {
        if (active) {
          stop();
          return;
        }
        stop();
        active = play;
        play.setAttribute("aria-pressed", "true");
        show(0);
      };
    }
    return stop;
  }

  // Website/platform-preview.js
  function setupPlatform(onChange) {
    const query = new URLSearchParams(location.search).get("platform");
    const detected = /^win/i.test(navigator.userAgentData?.platform || navigator.platform || "") ? "windows" : "mac";
    const buttons = document.querySelectorAll("[data-platform]");
    const guide = { mac: "#installation", windows: "#windows-installation" };
    const linked = location.hash === guide.windows ? "windows" : [guide.mac, "#first-open", "#install-permission"].includes(location.hash) ? "mac" : null;
    function select(platform) {
      document.documentElement.dataset.platform = platform;
      for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.platform === platform));
      for (const link of document.querySelectorAll("a[href]")) {
        const href = link.getAttribute("href");
        if (!/^(?:design\/index|index|en|download(?:-en)?|changelog(?:-en)?)\.html(?:$|[?#])/.test(href)) continue;
        const url = new URL(link.href);
        url.searchParams.set("platform", platform);
        if (href.startsWith("design/") && document.documentElement.lang === "en") url.searchParams.set("from", "en");
        if (Object.values(guide).includes(url.hash)) {
          url.hash = guide[platform];
        }
        link.setAttribute("href", href.split(/[?#]/)[0] + url.search + url.hash);
      }
    }
    select(linked || (query === "windows" || query === "mac" ? query : detected));
    for (const button of buttons) button.onclick = () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      select(button.dataset.platform);
      if (location.protocol !== "file:") {
        const url = new URL(location.href);
        url.searchParams.set("platform", button.dataset.platform);
        if ([...Object.values(guide), "#install-permission", "#first-open"].includes(url.hash)) {
          url.hash = guide[button.dataset.platform];
          const language = document.getElementById("language");
          if (language) language.setAttribute("href", language.getAttribute("href").split("#")[0] + url.hash);
        }
        history.replaceState(history.state, "", url);
      }
      onChange();
    };
  }

  // Website/jot.js
  var $ = (selector) => document.querySelector(selector);
  var english = document.documentElement.lang === "en";
  var phrase = (zh, en) => english ? en : zh;
  var root = document.documentElement;
  var stopGuide = setupInstallGuides();
  setupPlatform(stopGuide);
  window.addEventListener("pagehide", stopGuide);
  var motion = matchMedia("(prefers-reduced-motion: reduce)");
  var isLight = () => root.dataset.theme === "light";
  function syncTheme() {
    const label = isLight() ? phrase("\u5207\u6362\u6DF1\u8272\u6A21\u5F0F", "Switch to dark mode") : phrase("\u5207\u6362\u6D45\u8272\u6A21\u5F0F", "Switch to light mode");
    $("#mode").title = label;
    $("#mode").setAttribute("aria-label", label);
  }
  $("#mode").onclick = () => {
    function change() {
      root.dataset.theme = isLight() ? "dark" : "light";
      syncTheme();
    }
    if (document.startViewTransition && !motion.matches) document.startViewTransition(change);
    else change();
  };
  syncTheme();
  function matchAnchor() {
    const language = $("#language");
    language.setAttribute("href", language.getAttribute("href").split("#")[0] + location.hash);
  }
  matchAnchor();
  window.addEventListener("hashchange", matchAnchor);
  function lightField(canvas) {
    const ctx = canvas.getContext("2d");
    const dots = Array.from({ length: 65 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: i % 11 ? Math.random() + 0.3 : 2.5, phase: i * 5.84 }));
    let next, visible = false, last = 0;
    function draw(time) {
      if (time - last > 40 || !last) {
        const { width: w, height: h } = canvas;
        ctx.clearRect(0, 0, w, h);
        for (const dot of dots) {
          const phase = time * 6e-4 + dot.phase;
          const x = dot.x * w + 10 * Math.sin(phase), y = dot.y * h + 14 * Math.cos(phase);
          ctx.globalAlpha = 0.36 + 0.25 * Math.cos(phase * 2);
          ctx.fillStyle = isLight() ? "#738b39" : dot.r > 2 ? "#daff72" : "#fff";
          ctx.beginPath();
          ctx.arc(x, y, dot.r, 0, Math.PI * 2);
          ctx.fill();
          if (dot.r > 2) {
            ctx.fillRect(x - 7, y - 0.5, 14, 1);
            ctx.fillRect(x - 0.5, y - 7, 1, 14);
          }
        }
        last = time;
      }
      if (visible && !motion.matches) next = requestAnimationFrame(draw);
    }
    function resize() {
      cancelAnimationFrame(next);
      canvas.width = canvas.clientWidth * 1.5;
      canvas.height = canvas.clientHeight * 1.5;
      last = 0;
      draw(performance.now());
    }
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      resize();
    }).observe(canvas);
    motion.addEventListener("change", resize);
  }
  if ($("#dust")) lightField($("#dust"));
  if (!motion.matches) {
    const reveal = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.animate([{ opacity: 0.2, transform: "translateY(28px)" }, { opacity: 1, transform: "none" }], { duration: 770, easing: "cubic-bezier(.16,1,.3,1)" });
      reveal.unobserve(entry.target);
    }));
    document.querySelectorAll(".split,.closing,.download-section").forEach((s) => reveal.observe(s));
  }
  var menu = $("#menu");
  function toggleMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    $("#links").classList.toggle("open", open);
  }
  document.addEventListener("click", (event) => toggleMenu(menu.contains(event.target) && menu.getAttribute("aria-expanded") === "false"));
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (menu.getAttribute("aria-expanded") === "true") menu.focus();
    toggleMenu(false);
  });
})();
