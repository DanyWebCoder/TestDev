/* ==========================================================================
   Glisse Glass — Standalone Liquid Glass Engine (Canvas 2D + SVG Filters)
   ========================================================================== */
(function (global) {
  const supportsBackdropSvg =
    /\b(Chrome|Edg|Chromium)\//.test(navigator.userAgent) &&
    !/\b(CriOS|FxiOS)\b/.test(navigator.userAgent);

  let svgContainer = null;
  let svgDefs = null;
  let filterSeq = 0;

  function ensureSvgRoot() {
    if (svgDefs) return;
    svgContainer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svgContainer.setAttribute("id", "glisse-svg-defs");
    svgContainer.setAttribute("width", "0");
    svgContainer.setAttribute("height", "0");
    svgContainer.setAttribute("aria-hidden", "true");
    svgContainer.style.cssText =
      "position:fixed;inset:0;width:0;height:0;pointer-events:none;opacity:0;";
    svgDefs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    svgContainer.appendChild(svgDefs);
    document.body.appendChild(svgContainer);
  }

  function buildDisplacementPng(w, h, radius, bezelWidth, dome) {
    // Downscale huge cards slightly for instant 60fps generation, keeping pills 1:1
    const maxDim = 280;
    const scaleFactor = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(4, Math.round(w * scaleFactor));
    const ch = Math.max(4, Math.round(h * scaleFactor));

    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(cw, ch);
    const data = img.data;

    const r = Math.min(radius * scaleFactor, cw / 2, ch / 2);
    const hw = cw / 2 - r;
    const hh = ch / 2 - r;
    const bezel = Math.min(bezelWidth * scaleFactor, Math.min(cw, ch) * 0.48);

    for (let y = 0; y < ch; y++) {
      const py = y + 0.5 - ch / 2;
      const ay = Math.abs(py) - hh;
      for (let x = 0; x < cw; x++) {
        const px = x + 0.5 - cw / 2;
        const ax = Math.abs(px) - hw;

        const ox = Math.max(ax, 0);
        const oy = Math.max(ay, 0);
        const out = Math.hypot(ox, oy);
        const inn = Math.min(Math.max(ax, ay), 0);
        const depth = -(out + inn - r);

        let dx = 0;
        let dy = 0;

        if (depth > 0.4) {
          let nx = 0;
          let ny = 0;
          if (ax > 0 && ay > 0) {
            const len = out || 1;
            nx = Math.sign(px) * (ox / len);
            ny = Math.sign(py) * (oy / len);
          } else if (ax > ay) {
            nx = Math.sign(px);
          } else {
            ny = Math.sign(py);
          }

          const t = Math.max(0, Math.min(1, 1 - depth / Math.max(1, bezel)));
          let mag = Math.pow(t, 2.0);
          if (dome > 0) {
            const distC = Math.min(1, Math.hypot(px / (cw / 2), py / (ch / 2)));
            mag = Math.max(mag, dome * distC);
          }

          const edgeFade = Math.min(1, depth / 1.4);
          dx = -nx * mag * edgeFade;
          dy = -ny * mag * edgeFade;
        }

        const idx = (y * cw + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(128 + dx * 127)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dy * 127)));
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL("image/png");
  }

  function updateFilter(el) {
    if (!supportsBackdropSvg || !el || !el.isConnected) return;
    ensureSvgRoot();

    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (w < 6 || h < 6) return;

    const kind = el.dataset.lg || "card";
    const isLifted =
      el.classList.contains("is-lifted") ||
      (el.parentElement && el.parentElement.classList.contains("is-pill-lifted"));

    const radius = parseFloat(el.dataset.lgRadius || "24");

    let scale = 18;
    let blur = 9;
    let bezel = 14;
    let dome = 0;

    if (kind === "button" || kind === "logo") {
      if (isLifted) {
        scale = 32;
        blur = 0.6;
        bezel = Math.min(w, h) * 0.45;
        dome = 0.34;
      } else {
        scale = 20;
        blur = 6.5;
        bezel = 12;
      }
    } else if (kind === "bar") {
      scale = 22;
      blur = 10;
      bezel = 14;
    } else if (kind === "lens") {
      if (isLifted) {
        scale = 34;
        blur = 0.5;
        bezel = Math.min(w, h) * 0.46;
        dome = 0.42;
      } else {
        scale = 14;
        blur = 3.5;
        bezel = 10;
      }
    } else if (kind === "card") {
      if (isLifted) {
        scale = 30;
        blur = 0.8;
        bezel = 18;
        dome = 0.22;
      } else {
        scale = 24;
        blur = 11;
        bezel = 18;
      }
    }

    const sig = `${Math.round(w)}x${Math.round(h)}:${scale}:${blur}:${isLifted ? 1 : 0}`;
    if (el.dataset.lgSig === sig) return;
    el.dataset.lgSig = sig;

    let filterId = el.dataset.lgFilterId;
    let filterEl = filterId ? document.getElementById(filterId) : null;

    if (!filterEl) {
      filterId = `glisse-f-${++filterSeq}`;
      el.dataset.lgFilterId = filterId;
      filterEl = document.createElementNS("http://www.w3.org/2000/svg", "filter");
      filterEl.setAttribute("id", filterId);
      filterEl.setAttribute("filterUnits", "userSpaceOnUse");
      filterEl.setAttribute("primitiveUnits", "userSpaceOnUse");
      filterEl.setAttribute("color-interpolation-filters", "sRGB");
      svgDefs.appendChild(filterEl);
    }

    filterEl.setAttribute("x", "0");
    filterEl.setAttribute("y", "0");
    filterEl.setAttribute("width", String(w));
    filterEl.setAttribute("height", String(h));

    const png = buildDisplacementPng(w, h, radius, bezel, dome);
    filterEl.innerHTML = `
      <feImage x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" href="${png}" result="disp" />
      <feDisplacementMap in="SourceGraphic" in2="disp" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="refracted" />
      <feGaussianBlur in="refracted" stdDeviation="${blur}" edgeMode="duplicate" result="blurred" />
      <feColorMatrix in="blurred" type="saturate" values="1.6" />
    `;

    el.style.backdropFilter = `url(#${filterId})`;
    el.style.webkitBackdropFilter = `url(#${filterId})`;
  }

  function cleanupOrphanFilters() {
    if (!svgDefs) return;
    const filters = svgDefs.querySelectorAll("filter");
    filters.forEach((f) => {
      const id = f.getAttribute("id");
      if (!document.querySelector(`[data-lg-filter-id="${id}"]`)) {
        f.remove();
      }
    });
  }

  const resizeObs = new ResizeObserver((entries) => {
    for (const entry of entries) {
      updateFilter(entry.target);
    }
  });

  function observeAll(root = document) {
    cleanupOrphanFilters();
    root.querySelectorAll("[data-lg]").forEach((el) => {
      if (!el.dataset.lgObserved) {
        el.dataset.lgObserved = "1";
        resizeObs.observe(el);
      }
      updateFilter(el);
    });
  }

  /**
   * Makes any button, logo, or card lift into a crystal Liquid Glass lens
   * when held/lingered (~140ms) or dragged, allowing elastic pulling!
   */
  function attachPullable(el, options = {}) {
    if (!el || el.dataset.lgPullBound) return;
    el.dataset.lgPullBound = "1";
    el.classList.add("lg-pullable");

    const holdDelay = options.holdDelay ?? 140;
    const liftScale = options.liftScale ?? 1.09;
    const maxPull = options.maxPull ?? 120;
    const allowMouseInstantDrag = options.allowMouseInstantDrag ?? true;

    let suppressClickUntil = 0;

    el.addEventListener(
      "click",
      (e) => {
        if (performance.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true
    );

    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const startTime = performance.now();

      let lifted = false;
      let dragged = false;
      let finished = false;

      el.classList.add("is-pressing");

      function rubberBand(val, limit) {
        return limit * Math.tanh(val / (limit * 1.15));
      }

      function enterLifted() {
        if (lifted || finished) return;
        lifted = true;
        el.classList.remove("is-pressing");
        el.classList.add("is-lifted");
        el.style.transform = `translate3d(0px, 0px, 0) scale(${liftScale})`;
        updateFilter(el);
      }

      const holdTimer = setTimeout(enterLifted, holdDelay);

      function onMove(ev) {
        if (finished) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const dist = Math.hypot(dx, dy);

        // On touch, allow normal scroll if user immediately swipes vertically before hold activates
        if (!lifted && ev.pointerType !== "mouse" && dist > 9) {
          cleanup();
          return;
        }

        if (!lifted && ev.pointerType === "mouse" && allowMouseInstantDrag && dist > 6) {
          clearTimeout(holdTimer);
          enterLifted();
        }

        if (lifted) {
          if (ev.cancelable) ev.preventDefault();
          if (dist > 6) dragged = true;
          const rx = rubberBand(dx, maxPull);
          const ry = rubberBand(dy, maxPull);
          // Slight stretch along drag direction for liquid feel
          const stretch = Math.min(0.06, dist / 2200);
          el.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) scale(${(
            liftScale + stretch
          ).toFixed(3)})`;
        }
      }

      function cleanup() {
        if (finished) return;
        finished = true;
        clearTimeout(holdTimer);
        el.classList.remove("is-pressing");

        const heldLong = performance.now() - startTime >= 280;
        if (dragged || (lifted && heldLong)) {
          suppressClickUntil = performance.now() + 180;
        }

        if (lifted) {
          el.classList.remove("is-lifted");
          el.style.transform = "";
          updateFilter(el);
        }

        window.removeEventListener("pointermove", onMove, { passive: false });
        window.removeEventListener("pointerup", cleanup);
        window.removeEventListener("pointercancel", cleanup);
      }

      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", cleanup);
      window.addEventListener("pointercancel", cleanup);
    });
  }

  /**
   * Makes any segmented/nav pill bar lift its indicator into a crystal lens
   * that smoothly follows pointer across items!
   */
  function attachPillBar(container, itemSelector, pillEl, onPick) {
    if (!container || !pillEl || container.dataset.lgPillBound) return;
    container.dataset.lgPillBound = "1";

    let suppressClickUntil = 0;

    container.addEventListener(
      "click",
      (e) => {
        if (performance.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true
    );

    container.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const items = [...container.querySelectorAll(itemSelector)];
      if (!items.length) return;

      const startX = e.clientX;
      let lifted = false;
      let moved = false;
      let currentBest = null;

      function getLeftOffset(clientX, pillW) {
        const rect = container.getBoundingClientRect();
        const localX = clientX - rect.left;
        const pad = 6;
        return Math.max(pad, Math.min(rect.width - pillW - pad, localX - pillW / 2));
      }

      function findNearest(centerLeft, pillW) {
        const cRect = container.getBoundingClientRect();
        const center = centerLeft + pillW / 2;
        let best = items[0];
        let bestDist = Infinity;
        for (const it of items) {
          const r = it.getBoundingClientRect();
          const ic = r.left - cRect.left + r.width / 2;
          const d = Math.abs(ic - center);
          if (d < bestDist) {
            bestDist = d;
            best = it;
          }
        }
        return best;
      }

      function enterLift(clientX) {
        if (lifted) return;
        lifted = true;
        container.classList.add("is-pill-lifted");
        updateFilter(pillEl);

        const pillW = pillEl.offsetWidth || items[0].offsetWidth;
        const left = getLeftOffset(clientX, pillW);
        pillEl.style.left = `${left}px`;
        currentBest = findNearest(left, pillW);
        if (currentBest) {
          items.forEach((it) => it.classList.toggle("active", it === currentBest));
        }
      }

      const holdTimer = setTimeout(() => enterLift(startX), 120);

      function onMove(ev) {
        const dx = Math.abs(ev.clientX - startX);
        if (!lifted && dx > 5) {
          clearTimeout(holdTimer);
          enterLift(ev.clientX);
        }
        if (lifted) {
          if (ev.cancelable) ev.preventDefault();
          if (dx > 5) moved = true;
          const pillW = pillEl.offsetWidth || items[0].offsetWidth;
          const left = getLeftOffset(ev.clientX, pillW);
          pillEl.style.left = `${left}px`;
          currentBest = findNearest(left, pillW);
          if (currentBest) {
            items.forEach((it) => it.classList.toggle("active", it === currentBest));
          }
        }
      }

      function onUp() {
        clearTimeout(holdTimer);
        if (lifted) {
          container.classList.remove("is-pill-lifted");
          updateFilter(pillEl);
          if (moved || lifted) {
            suppressClickUntil = performance.now() + 180;
            if (currentBest && typeof onPick === "function") {
              onPick(currentBest);
            }
          }
        }
        window.removeEventListener("pointermove", onMove, { passive: false });
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      }

      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    });
  }

  global.GlisseGlass = {
    supportsSvgRefraction: supportsBackdropSvg,
    refresh: observeAll,
    updateFilter,
    attachPullable,
    attachPillBar,
  };
})(window); 
