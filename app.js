/* Banner Studio — генератор банерів на Gemini API (усе працює в браузері) */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const KEY_STORAGE = "bannerStudio.apiKey";
  const API = "https://generativelanguage.googleapis.com/v1beta/models/";

  const PRESETS = [
    { name: "Facebook / LinkedIn", w: 1200, h: 628 },
    { name: "Instagram пост", w: 1080, h: 1080 },
    { name: "Instagram 4:5", w: 1080, h: 1350 },
    { name: "Сторіз", w: 1080, h: 1920 },
    { name: "Full HD", w: 1920, h: 1080 },
    { name: "YouTube обкладинка", w: 1280, h: 720 },
    { name: "Шапка сайту", w: 1920, h: 600 },
    { name: "Лідерборд", w: 728, h: 90 },
    { name: "Банер 300×250", w: 300, h: 250 },
  ];

  // Співвідношення сторін, які підтримує генерація зображень у Gemini
  const RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];

  const state = {
    template: null,     // {file, url, mime, data}
    elements: [],       // [{file, url, mime, data}]
    history: [],        // [{url, w, h}]
    current: -1,
  };

  /* ---------- Розміри ---------- */
  const widthEl = $("width"), heightEl = $("height");

  function renderPresets() {
    const box = $("presets");
    box.innerHTML = "";
    PRESETS.forEach((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.innerHTML = `${p.name}<small>${p.w}×${p.h}</small>`;
      b.onclick = () => { widthEl.value = p.w; heightEl.value = p.h; onSizeChange(); };
      box.appendChild(b);
    });
  }

  function closestRatio(w, h) {
    const target = Math.log(w / h);
    let best = RATIOS[0], diff = Infinity;
    for (const r of RATIOS) {
      const [a, b] = r.split(":").map(Number);
      const d = Math.abs(Math.log(a / b) - target);
      if (d < diff) { diff = d; best = r; }
    }
    return best;
  }

  function onSizeChange() {
    const w = +widthEl.value || 1, h = +heightEl.value || 1;
    [...$("presets").children].forEach((c, i) =>
      c.classList.toggle("active", PRESETS[i].w === w && PRESETS[i].h === h));
    const r = closestRatio(w, h);
    const [a, b] = r.split(":").map(Number);
    const exact = Math.abs(a / b - w / h) < 0.01;
    $("ratioHint").textContent = exact
      ? `Співвідношення ${r}: модель згенерує саме його.`
      : `Модель згенерує у ${r}, потім результат буде обрізано точно до ${w}×${h}.`;
    // рамка-заглушка
    const max = 260, s = Math.min(max / w, max / h);
    $("phFrame").style.width = Math.round(w * s) + "px";
    $("phFrame").style.height = Math.round(h * s) + "px";
  }

  widthEl.addEventListener("input", onSizeChange);
  heightEl.addEventListener("input", onSizeChange);
  $("swapBtn").onclick = () => {
    [widthEl.value, heightEl.value] = [heightEl.value, widthEl.value];
    onSizeChange();
  };

  /* ---------- Завантаження файлів ---------- */
  function readFile(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const url = r.result;
        resolve({ file, url, mime: file.type || "image/png", data: url.split(",")[1] });
      };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  async function addFiles(target, files) {
    const imgs = [...files].filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return;
    if (target === "template") {
      state.template = await readFile(imgs[0]);
    } else {
      for (const f of imgs) state.elements.push(await readFile(f));
    }
    renderThumbs();
  }

  function renderThumbs() {
    const draw = (box, items, onRemove) => {
      box.innerHTML = "";
      items.forEach((it, i) => {
        const d = document.createElement("div");
        d.className = "thumb";
        d.innerHTML = `<img alt="" src="${it.url}"><button type="button" title="Прибрати">✕</button>`;
        d.querySelector("button").onclick = () => onRemove(i);
        box.appendChild(d);
      });
    };
    draw($("templateThumbs"), state.template ? [state.template] : [], () => { state.template = null; renderThumbs(); });
    draw($("elementsThumbs"), state.elements, (i) => { state.elements.splice(i, 1); renderThumbs(); });
  }

  document.querySelectorAll(".drop").forEach((drop) => {
    const target = drop.dataset.target;
    const input = drop.querySelector("input");
    input.addEventListener("change", () => { addFiles(target, input.files); input.value = ""; });
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", (e) => addFiles(target, e.dataTransfer.files));
  });

  /* ---------- Накладання тексту ---------- */
  $("overlayToggle").addEventListener("change", (e) => { $("overlayOpts").hidden = !e.target.checked; redrawCurrent(); });
  ["ovPos", "ovSize", "ovColor", "ovShadow", "text"].forEach((id) =>
    $(id).addEventListener("input", () => { if ($("overlayToggle").checked) redrawCurrent(); }));

  /* ---------- API-ключ ---------- */
  const getKey = () => localStorage.getItem(KEY_STORAGE) || "";
  function updateKeyBtn() { $("keyBtn").textContent = getKey() ? "🔑 Ключ збережено" : "🔑 Додати API-ключ"; }
  function openKeyDialog() { $("keyInput").value = getKey(); $("keyDialog").showModal(); }
  $("keyBtn").onclick = openKeyDialog;
  $("keySave").onclick = () => { localStorage.setItem(KEY_STORAGE, $("keyInput").value.trim()); updateKeyBtn(); };
  $("keyClear").onclick = () => { localStorage.removeItem(KEY_STORAGE); $("keyInput").value = ""; updateKeyBtn(); };

  /* ---------- Промпт ---------- */
  function buildPrompt(w, h, ratio) {
    const desc = $("desc").value.trim();
    const bg = $("bg").value.trim();
    const text = $("text").value.trim();
    const overlay = $("overlayToggle").checked;
    const lines = [];

    lines.push(`Create a professional, high-quality advertising banner. Final size ${w}x${h} px (aspect ratio ${ratio}).`);
    if (desc) lines.push(`Banner concept and style: ${desc}`);
    if (bg) lines.push(`Background: ${bg}`);

    let imgIndex = 1;
    if (state.template) {
      lines.push(`Image ${imgIndex} is a TEMPLATE: follow its layout, composition, color palette and visual style closely, but produce a new, clean banner.`);
      imgIndex++;
    }
    if (state.elements.length) {
      const range = state.elements.length === 1 ? `Image ${imgIndex}` : `Images ${imgIndex}–${imgIndex + state.elements.length - 1}`;
      lines.push(`${range}: ELEMENTS that must appear on the banner (logos, products, people, objects). Keep them recognizable and faithful to the originals: do not redraw logos or change product details. Integrate them naturally into the composition.`);
    }

    if (overlay) {
      lines.push(`Do NOT render any text, letters or words on the image. Leave clean empty space near the ${$("ovPos").value} of the banner for text that will be added later.`);
    } else if (text) {
      lines.push(`Text on the banner (render it exactly as written, keep the original language and spelling, legible typography, clear hierarchy): ${text}`);
    } else {
      lines.push("No text on the banner unless it is part of the provided elements.");
    }
    lines.push("Fill the whole canvas edge to edge, no borders or frames, no mockup, no watermark.");
    return lines.join("\n");
  }

  /* ---------- Генерація ---------- */
  async function generate() {
    hideError();
    const key = getKey();
    if (!key) { openKeyDialog(); return; }

    const w = Math.round(+widthEl.value), h = Math.round(+heightEl.value);
    if (!(w >= 64 && h >= 64)) { showError("Вкажіть ширину й висоту (мінімум 64 px)."); return; }
    if (!$("desc").value.trim() && !$("bg").value.trim() && !$("text").value.trim() && !state.template && !state.elements.length) {
      showError("Опишіть банер або додайте зображення."); return;
    }

    const ratio = closestRatio(w, h);
    const model = $("customModel").value.trim() || $("model").value;
    const parts = [{ text: buildPrompt(w, h, ratio) }];
    if (state.template) parts.push({ inline_data: { mime_type: state.template.mime, data: state.template.data } });
    state.elements.forEach((e) => parts.push({ inline_data: { mime_type: e.mime, data: e.data } }));

    setLoading(true);
    try {
      const res = await fetch(`${API}${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
            imageConfig: { aspectRatio: ratio },
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);

      const outParts = json.candidates?.[0]?.content?.parts || [];
      const img = outParts.find((p) => p.inlineData || p.inline_data);
      const note = outParts.filter((p) => p.text).map((p) => p.text).join("\n").trim();
      if (!img) {
        const reason = json.candidates?.[0]?.finishReason || json.promptFeedback?.blockReason;
        throw new Error("Модель не повернула зображення." + (reason ? ` Причина: ${reason}.` : "") + (note ? `\n${note}` : ""));
      }
      const d = img.inlineData || img.inline_data;
      const src = `data:${d.mimeType || d.mime_type || "image/png"};base64,${d.data}`;
      const bitmap = await loadImage(src);

      state.history.unshift({ img: bitmap, w, h });
      if (state.history.length > 12) state.history.pop();
      state.current = 0;
      redrawCurrent();
      renderHistory();

      $("modelNote").hidden = !note;
      $("modelNote").textContent = note;
    } catch (err) {
      showError(friendlyError(err.message));
    } finally {
      setLoading(false);
    }
  }

  function friendlyError(msg) {
    if (/API key not valid|API_KEY_INVALID/i.test(msg)) return "Невірний API-ключ. Перевірте його (кнопка «🔑» вгорі).";
    if (/quota|RESOURCE_EXHAUSTED|429/i.test(msg)) return "Перевищено ліміт або на ключі не підключено білінг.\n" + msg;
    if (/not found|is not supported/i.test(msg)) return "Модель недоступна для цього ключа. Оберіть іншу в розділі «Додатково».\n" + msg;
    if (/Failed to fetch/i.test(msg)) return "Немає з'єднання з Google API. Перевірте інтернет.";
    return msg;
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = src;
    });
  }

  /* ---------- Малювання на canvas: обрізка під точний розмір + текст ---------- */
  function redrawCurrent() {
    const item = state.history[state.current];
    if (!item) return;
    const { img, w, h } = item;
    const c = $("canvas"), ctx = c.getContext("2d");
    c.width = w; c.height = h;

    // cover: заповнюємо весь банер, обрізаючи зайве по центру
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);

    if ($("overlayToggle").checked && $("text").value.trim()) drawOverlay(ctx, w, h);

    c.hidden = false;
    $("placeholder").hidden = true;
    $("actions").hidden = false;
    $("sizeLabel").textContent = `${w} × ${h} px`;
  }

  function drawOverlay(ctx, w, h) {
    const text = $("text").value.trim();
    const size = Math.max(10, Math.round(Math.min(w, h) * (+$("ovSize").value || 8) / 100 * (w > h ? 1 : 0.9)));
    const pad = Math.round(Math.min(w, h) * 0.07);
    const maxW = w - pad * 2;
    ctx.font = `800 ${size}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = $("ovColor").value;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // перенесення рядків
    const lines = [];
    text.split(/\n/).forEach((para) => {
      let line = "";
      para.split(/\s+/).forEach((word) => {
        const test = line ? line + " " + word : word;
        if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; }
        else line = test;
      });
      lines.push(line);
    });

    const lh = size * 1.15, total = lh * lines.length;
    const pos = $("ovPos").value;
    let y = pos === "top" ? pad + lh / 2 : pos === "center" ? h / 2 - total / 2 + lh / 2 : h - pad - total + lh / 2;

    if ($("ovShadow").checked) {
      ctx.shadowColor = "rgba(0,0,0,.45)";
      ctx.shadowBlur = size * 0.35;
      ctx.shadowOffsetY = size * 0.06;
    }
    lines.forEach((l) => { ctx.fillText(l, w / 2, y); y += lh; });
    ctx.shadowColor = "transparent";
  }

  function renderHistory() {
    const box = $("history");
    box.innerHTML = "";
    state.history.forEach((it, i) => {
      const im = document.createElement("img");
      im.src = it.img.src;
      im.alt = `Варіант ${i + 1}`;
      im.className = i === state.current ? "active" : "";
      im.onclick = () => {
        state.current = i;
        widthEl.value = it.w; heightEl.value = it.h; onSizeChange();
        redrawCurrent(); renderHistory();
      };
      box.appendChild(im);
    });
    $("historyWrap").hidden = state.history.length < 2;
  }

  /* ---------- UI-допоміжне ---------- */
  function setLoading(on) {
    $("genBtn").disabled = on;
    $("regenBtn").disabled = on;
    $("genBtn").querySelector(".spinner").hidden = !on;
    $("genBtn").querySelector(".btn-label").textContent = on ? "Генеруємо…" : "✨ Згенерувати банер";
    $("preview").classList.toggle("loading", on);
  }
  function showError(m) { $("error").textContent = m; $("error").hidden = false; }
  function hideError() { $("error").hidden = true; }

  $("form").addEventListener("submit", (e) => { e.preventDefault(); generate(); });
  $("regenBtn").onclick = generate;
  $("downloadBtn").onclick = () => {
    const item = state.history[state.current];
    $("canvas").toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `banner-${item.w}x${item.h}-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, "image/png");
  };

  /* ---------- Старт ---------- */
  renderPresets();
  onSizeChange();
  updateKeyBtn();
  document.fonts?.load("800 40px Inter");
})();
