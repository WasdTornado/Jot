export const phoneQuery = "(max-width:780px), (pointer:coarse) and (max-width:1024px) and (max-height:540px)";

const phrase = (zh, en) => document.documentElement.lang === "en" ? en : zh;

function installURL() {
  const file = phrase("download.html", "download-en.html");
  const url = new URL(file, "https://wasdtornado.github.io/Jot/");
  url.searchParams.set("platform", document.documentElement.dataset.platform === "windows" ? "windows" : "mac");
  return url.href;
}
export function setupHandoff(host, device = navigator) {
  const row = document.createElement("div");
  row.className = "handoff";
  row.innerHTML = `
  <button type="button" data-share><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8l4-4 4 4m-4-4v11M7 11H5a1 1 0 0 0-1 1v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a1 1 0 0 0-1-1h-2"/></svg>${phrase("分享安装链接", "Share link")}</button>
  <button type="button" data-copy><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M5 16a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h8q2 0 2 2"/></svg>${phrase("复制安装链接", "Copy link")}</button>
  <span role="status"></span><input readonly hidden aria-label="${phrase("安装页网址", "Installation page URL")}">`;
  const share = row.querySelector("[data-share]");
  const copy = row.querySelector("[data-copy]");
  const message = row.querySelector("[role=status]");
  const field = row.querySelector("input");
  function clear() {
    field.hidden = true;
    message.textContent = "";
  }
  function manual(url) {
    message.textContent = phrase("请长按下方网址复制", "Press and hold to copy the link.");
    field.value = url;
    field.hidden = false;
    field.select();
  }
  copy.onclick = async () => {
    clear();
    const url = installURL();
    try {
      await device.clipboard.writeText(url);
      if (installURL() === url) message.textContent = phrase("已复制，可发到电脑打开", "Copied. Open this link on your computer.");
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
