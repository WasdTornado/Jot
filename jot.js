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

  // Website/mobile/viewport.js
  var phoneQuery = "(max-width:780px), (pointer:coarse) and (max-width:1024px) and (max-height:540px)";

  // Website/experience/language.js
  var phrase = (zh, en) => document.documentElement.lang === "en" ? en : zh;

  // Website/mobile/handoff.js
  function installURL() {
    const file = phrase("download.html", "download-en.html");
    const url = new URL(file, "https://wasdtornado.github.io/Jot/");
    url.searchParams.set("platform", document.documentElement.dataset.platform === "windows" ? "windows" : "mac");
    return url.href;
  }
  function setupHandoff(host, device = navigator) {
    const row = document.createElement("div");
    row.className = "handoff";
    row.innerHTML = `
    <button type="button" data-share><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8l4-4 4 4m-4-4v11M7 11H5a1 1 0 0 0-1 1v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a1 1 0 0 0-1-1h-2"/></svg>${phrase("\u5206\u4EAB\u5B89\u88C5\u94FE\u63A5", "Share link")}</button>
    <button type="button" data-copy><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M5 16a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h8q2 0 2 2"/></svg>${phrase("\u590D\u5236\u5B89\u88C5\u94FE\u63A5", "Copy link")}</button>
    <span role="status"></span><input readonly hidden aria-label="${phrase("\u5B89\u88C5\u9875\u7F51\u5740", "Installation page URL")}">`;
    const share = row.querySelector("[data-share]");
    const copy = row.querySelector("[data-copy]");
    const message = row.querySelector("[role=status]");
    const field = row.querySelector("input");
    function clear() {
      field.hidden = true;
      message.textContent = "";
    }
    function manual(url) {
      message.textContent = phrase("\u8BF7\u957F\u6309\u4E0B\u65B9\u7F51\u5740\u590D\u5236", "Press and hold to copy the link.");
      field.value = url;
      field.hidden = false;
      field.select();
    }
    copy.onclick = async () => {
      clear();
      const url = installURL();
      try {
        await device.clipboard.writeText(url);
        if (installURL() === url) message.textContent = phrase("\u5DF2\u590D\u5236\uFF0C\u53EF\u53D1\u5230\u7535\u8111\u6253\u5F00", "Copied. Open this link on your computer.");
      } catch {
        if (installURL() === url) manual(url);
      }
    };
    share.hidden = typeof device.share !== "function";
    share.onclick = async () => {
      clear();
      const url = installURL();
      try {
        await device.share({ title: "Jot", url });
      } catch (error) {
        if (error.name !== "AbortError" && installURL() === url) manual(url);
      }
    };
    row.addEventListener("reset-handoff", clear);
    host.append(row);
    return row;
  }

  // Website/jot.js
  var $ = (selector) => document.querySelector(selector);
  var english = document.documentElement.lang === "en";
  var phrase2 = (zh, en) => english ? en : zh;
  var root = document.documentElement;
  var stopGuide = setupInstallGuides();
  var downloadSwitch = $(".download-intro .os-switch");
  var handoff;
  if (downloadSwitch) {
    let placeHandoff = function() {
      if (phone.matches) {
        handoff ??= setupHandoff(downloadSwitch.parentElement);
        downloadSwitch.after(handoff);
      } else handoff?.remove();
    };
    const phone = matchMedia(phoneQuery);
    placeHandoff();
    phone.addEventListener("change", placeHandoff);
  }
  setupPlatform(() => {
    stopGuide();
    handoff?.dispatchEvent(new Event("reset-handoff"));
  });
  window.addEventListener("pagehide", stopGuide);
  var motion = matchMedia("(prefers-reduced-motion: reduce)");
  var isLight = () => root.dataset.theme === "light";
  function syncTheme() {
    const label = isLight() ? phrase2("\u5207\u6362\u6DF1\u8272\u6A21\u5F0F", "Switch to dark mode") : phrase2("\u5207\u6362\u6D45\u8272\u6A21\u5F0F", "Switch to light mode");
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
