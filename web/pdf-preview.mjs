const PDFJS = "/plugins/pdfjs/6.5.438/";

export async function openPdfPreview(url) {
  const dialog = document.createElement("dialog");
  if (typeof dialog.showModal !== "function") {
    const link = document.createElement("a");
    link.href = url;
    link.download = "附件.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }
  dialog.id = "pdf-preview";
  dialog.setAttribute("aria-label", "PDF 附件预览");
  dialog.innerHTML = `
    <div class="pdf-toolbar">
      <b>PDF 附件</b>
      <button type="button" class="soft" data-prev disabled>上一页</button>
      <button type="button" class="soft" data-next disabled>下一页</button>
      <a class="soft" data-download download="附件.pdf">下载 PDF</a>
      <button type="button" class="soft" data-close autofocus>关闭</button>
    </div>
    <p role="status" aria-live="polite">正在打开 PDF…</p>
    <div class="pdf-page"><canvas hidden aria-label="PDF 当前页"></canvas></div>`;
  const previous = dialog.querySelector("[data-prev]");
  const next = dialog.querySelector("[data-next]");
  const status = dialog.querySelector("[role=status]");
  const viewport = dialog.querySelector(".pdf-page");
  const canvas = viewport.querySelector("canvas");
  dialog.querySelector("[data-download]").href = url;
  dialog.querySelector("[data-close]").onclick = () => dialog.close();

  let loading, pdf, renderTask, pageNumber = 1;
  function releaseCanvas() {
    canvas.hidden = true;
    canvas.width = 0;
    canvas.height = 0;
  }
  dialog.addEventListener("close", () => {
    dialog.remove();
    renderTask?.cancel();
    loading?.destroy().catch(() => {});
    releaseCanvas();
  }, { once: true });
  document.body.appendChild(dialog);
  dialog.showModal();

  async function renderPage(number) {
    previous.disabled = next.disabled = true;
    status.textContent = "正在加载第 " + number + " 页…";
    canvas.hidden = true;
    const page = await pdf.getPage(number);
    try {
      if (!dialog.open) return;
      const size = page.getViewport({ scale: 1 });
      const scale = Math.min(1640 / size.width, 2400 / size.height, 3);
      const pageViewport = page.getViewport({ scale });
      canvas.width = Math.ceil(pageViewport.width);
      canvas.height = Math.ceil(pageViewport.height);
      renderTask = page.render({ canvas, viewport: pageViewport });
      await renderTask.promise;
      if (!dialog.open) return;
      pageNumber = number;
      status.textContent = number + " / " + pdf.numPages + " 页";
      canvas.hidden = false;
      viewport.scrollTop = 0;
    } catch (error) {
      if (dialog.open) throw error;
    } finally {
      renderTask = null;
      page.cleanup();
      previous.disabled = pageNumber <= 1;
      next.disabled = pageNumber >= pdf.numPages;
    }
  }

  function displayError() {
    if (!dialog.open) return;
    releaseCanvas();
    status.textContent = "无法预览此 PDF。可下载后用系统阅读器打开。";
  }

  previous.onclick = () => renderPage(pageNumber - 1).catch(displayError);
  next.onclick = () => renderPage(pageNumber + 1).catch(displayError);
  try {
    const { getDocument, GlobalWorkerOptions } = await import(PDFJS + "pdf.min.mjs");
    if (!dialog.open) return;
    GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
    loading = getDocument({
      url,
      cMapUrl: PDFJS + "cmaps/",
      cMapPacked: true,
      standardFontDataUrl: PDFJS + "standard_fonts/",
      iccUrl: PDFJS + "iccs/",
      wasmUrl: PDFJS + "wasm/",
      disableFontFace: true,
      isEvalSupported: false,
      useWasm: false,
      maxImageSize: 16000000,
      enableXfa: false,
      disableAutoFetch: true,
      disableStream: true,
    });
    pdf = await loading.promise;
    if (dialog.open) await renderPage(1);
  } catch {
    displayError();
  }
}
