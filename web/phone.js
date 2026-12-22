const frame = document.querySelector("iframe"),
  size = document.querySelector("select");
function resize() {
  const [w, h] = size.value.split(",").map(Number);
  const scale = Math.min(
    1,
    (innerHeight - 42) / (h + 16),
    (innerWidth - 332) / (w + 16),
  );
  frame.style.cssText =
    "width:" +
    (w + 16) +
    "px;height:" +
    (h + 16) +
    "px;transform:scale(" +
    scale +
    ")";
  frame.parentElement.style.cssText =
    "width:" + scale * (w + 16) + "px;height:" + scale * (h + 16) + "px";
}
size.onchange = window.onresize = resize;
resize();
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
  document.querySelector("#roles").hidden = !e.data.demo;
  document
    .querySelectorAll("button")
    .forEach((b) =>
      b.classList.toggle("active", b.dataset.id === e.data.username),
    );
});
document
  .querySelectorAll("button")
  .forEach(
    (b) =>
      (b.onclick = () =>
        frame.contentWindow.postMessage(
          { login: b.dataset.id },
          location.origin,
        )),
  );
