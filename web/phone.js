const frame = document.querySelector("iframe"),
  size = document.querySelector("select"),
  rotateBtn = document.querySelector("#rotate"),
  dimLabel = document.querySelector("#dim-label");

let rotated = false;

function currentDims() {
  const [w, h] = size.value.split(",").map(Number);
  return rotated ? [h, w] : [w, h];
}

function resize() {
  const [w, h] = currentDims();
  if (dimLabel) {
    dimLabel.textContent = `${w} × ${h} px${w > h ? " · 横屏" : " · 竖屏"}`;
  }
  const scale = Math.min(
    1,
    Math.max(0.25, (innerHeight - 42) / (h + 16)),
    Math.max(0.25, (innerWidth - 360) / (w + 16)),
  );
  const radius = Math.max(w, h) >= 960 && Math.min(w, h) >= 580 ? 22 : 34;
  frame.style.cssText =
    `width:${w + 16}px;height:${h + 16}px;border-radius:${radius}px;transform:scale(${scale})`;
  frame.parentElement.style.cssText =
    `width:${scale * (w + 16)}px;height:${scale * (h + 16)}px`;
}

size.onchange = () => {
  rotated = false;
  resize();
};
if (rotateBtn) {
  rotateBtn.onclick = () => {
    rotated = !rotated;
    resize();
  };
}
window.onresize = resize;
resize();

window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
  if (e.data.mode === "light" || e.data.mode === "dark") {
    document.documentElement.setAttribute("data-sim-mode", e.data.mode);
  }
  if ("demo" in e.data) {
    document.querySelector("#roles").hidden = !e.data.demo;
    document
      .querySelectorAll("#roles button")
      .forEach((b) =>
        b.classList.toggle("active", b.dataset.id === e.data.username),
      );
  }
});

document
  .querySelectorAll("#roles button")
  .forEach(
    (b) =>
      (b.onclick = () =>
        frame.contentWindow.postMessage(
          { login: b.dataset.id },
          location.origin,
        )),
  );
