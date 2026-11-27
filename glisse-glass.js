/* ==========================================================================
   Glisse Glass — Edge-Refractive Liquid Glass & Elastic Stretch Engine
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

  function buildDisplacementPng(w, h, radius, bezelWidth, dome, rimPower) {
    const maxDim = 240;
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
    const bezel = Math.min(bezelWidth * scaleFactor, Math.min(cw, ch) * 0.49);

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

        if (depth > 0.35) {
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
          const rimMag = Math.pow(t, rimPower);

          const cx = px / (cw / 2);
          const cy = py / (ch / 2);

          const edgeFade = Math.min(1, depth / 1.2);
          dx = (-nx * rimMag - cx * dome) * edgeFade;
          dy = (-ny * rimMag - cy * dome) * edgeFade;

          const magLen = Math.hypot(dx, dy);
          if (magLen > 1) {
            dx /= magLen;
            dy /= magLen;
          }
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

    let scale = 20;
    let blur = 2.0;
    let bezel = 14;
    let dome = 0.08;
    let rimPower = 1.65;
    let sat = 1.10;

    if (kind === "logo") {
      // Clean rim refraction bending page text under the logo like a glass droplet
      scale = isLifted ? 26 : 20;
      blur = isLifted ? 0.5 : 0.7;
      bezel = Math.min(h * 0.44, 15);
      dome = isLifted ? 0.14 : 0.09;
      rimPower = 1.7;
      sat = 1.10;
    } else if (kind === "bar") {
      // Slightly gentler distortion on navbar
      scale = 16;
      blur = 0.85;
      bezel = Math.min(h * 0.36, 12);
      dome = 0.05;
      rimPower = 1.85;
      sat = 1.09;
    } else if (kind === "lens") {
      // Crystal bubble over nav text: pure clean center, subtle refraction strictly along its inner rim!
      scale = isLifted ? 15 : 10;
      blur = isLifted ? 0.25 : 1.0;
      bezel = isLifted ? Math.min(h * 0.26, 9) : 7;
      dome = 0;
      rimPower = 2.0;
      sat = 1.08;
    } else if (kind === "button") {
      scale = isLifted ? 26 : 19;
      blur = isLifted ? 0.55 : 1.35;
      bezel = Math.min(h * 0.40, 14);
      dome = isLifted ? 0.14 : 0.07;
      rimPower = 1.75;
      sat = 1.10;
    } else if (kind === "card") {
      scale = 20;
      blur = 3.8;
      bezel = 18;
      dome = 0.04;
      rimPower = 1.7;
      sat = 1.08;
    }

    const qw = Math.round(w / 3) * 3;
    const qh = Math.round(h / 2) * 2;
    const sig = `${qw}x${qh}:${scale}:${blur}:${bezel}:${isLifted ? 1 : 0}`;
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

      const feImg = document.createElementNS("http://www.w3.org/2000/svg", "feImage");
      feImg.setAttribute("x", "0");
      feImg.setAttribute("y", "0");
      feImg.setAttribute("preserveAspectRatio", "none");
      feImg.setAttribute("result", "disp");

      const feDisp = document.createElementNS("http://www.w3.org/2000/svg", "feDisplacementMap");
      feDisp.setAttribute("in", "SourceGraphic");
      feDisp.setAttribute("in2", "disp");
      feDisp.setAttribute("xChannelSelector", "R");
      feDisp.setAttribute("yChannelSelector", "G");
      feDisp.setAttribute("result", "refracted");

      const feBlur = document.createElementNS("http://www.w3.org/2000/svg", "feGaussianBlur");
      feBlur.setAttribute("in", "refracted");
      feBlur.setAttribute("edgeMode", "duplicate");
      feBlur.setAttribute("result", "blurred");

      const feSat = document.createElementNS("http://www.w3.org/2000/svg", "feColorMatrix");
      feSat.setAttribute("in", "blurred");
      feSat.setAttribute("type", "saturate");

      filterEl.appendChild(feImg);
      filterEl.appendChild(feDisp);
      filterEl.appendChild(feBlur);
      filterEl.appendChild(feSat);
      svgDefs.appendChild(filterEl);
    }

    filterEl.setAttribute("x", "0");
    filterEl.setAttribute("y", "0");
    filterEl.setAttribute("width", String(w));
    filterEl.setAttribute("height", String(h));

    const [feImg, feDisp, feBlur, feSat] = filterEl.children;
    const png = buildDisplacementPng(w, h, radius, bezel, dome, rimPower);

    feImg.setAttribute("width", String(w));
    feImg.setAttribute("height", String(h));
    feImg.setAttribute("href", png);
    feDisp.setAttribute("scale", String(scale));
    feBlur.setAttribute("stdDeviation", String(blur));
    feSat.setAttribute("values", String(sat));

    el.style.backdropFilter = `url(#${filterId})`;
    el.style.webkitBackdropFilter = `url(#${filterId})`;
  }

  function cleanupOrphanFilters() {
    if (!svgDefs) return;
    svgDefs.querySelectorAll("filter").forEach((f) => {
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
   * In-place elastic stretchable Liquid Glass button / logo / modal close.
   * Stays stretched infinitely within limits until pointer is actually released!
   */
  function attachPullable(el, options = {}) {
    if (!el || el.dataset.lgPullBound) return;
    el.dataset.lgPullBound = "1";
    el.classList.add("lg-pullable");
    el.setAttribute("draggable", "false");
    el.querySelectorAll("*").forEach((ch) => ch.setAttribute("draggable", "false"));

    el.addEventListener("dragstart", (e) => e.preventDefault());
    el.addEventListener("selectstart", (e) => e.preventDefault());
    el.addEventListener("contextmenu", (e) => e.preventDefault());

    const holdDelay = options.holdDelay ?? 100;
    const maxAnchorShift = options.maxAnchorShift ?? 7;
    const maxStretchX = options.maxStretchX ?? 0.16;
    const maxStretchY = options.maxStretchY ?? 0.14;
    const pullRange = options.pullRange ?? 75;

    let suppressClickUntil = 0;
    let activePointerId = null;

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
      if (activePointerId !== null) return;
      if (e.pointerType === "mouse") e.preventDefault();

      const pointerId = e.pointerId;
      activePointerId = pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const startTime = performance.now();

      let lastDx = 0;
      let lastDy = 0;
      let lifted = false;
      let stretched = false;
      let finished = false;
      let captured = false;

      el.classList.add("is-pressing");

      function applyStretch(dx, dy) {
        const dist = Math.hypot(dx, dy);
        const p = Math.min(1, 0.22 + (1 - Math.exp(-dist / pullRange)) * 0.78);
        const nx = Math.tanh(dx / 65);
        const ny = Math.tanh(dy / 55);

        const tx = nx * maxAnchorShift;
        const ty = ny * (maxAnchorShift * 0.8);

        const ax = Math.abs(nx);
        const ay = Math.abs(ny);
        const sx = 1.04 + ax * maxStretchX - ay * 0.025;
        const sy = 1.04 + ay * maxStretchY - ax * 0.025;

        el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        el.style.setProperty("--lg-pull", p.toFixed(3));
        el.style.setProperty("--lg-glow-x", `${(50 + nx * 36).toFixed(1)}%`);
        el.style.setProperty("--lg-glow-y", `${(50 + ny * 36).toFixed(1)}%`);
      }

      function enterLifted(dx, dy) {
        if (lifted || finished) return;
        lifted = true;
        el.classList.remove("is-pressing");
        el.classList.add("is-lifted");
        try {
          el.setPointerCapture(pointerId);
          captured = true;
        } catch (_) {}
        applyStretch(dx, dy);
        updateFilter(el);
      }

      const holdTimer = setTimeout(() => enterLifted(lastDx, lastDy), holdDelay);

      function onTouchMove(ev) {
        if (!finished && lifted && ev.cancelable) {
          ev.preventDefault();
        }
      }

      function onMove(ev) {
        if (finished || ev.pointerId !== pointerId) return;
        lastDx = ev.clientX - startX;
        lastDy = ev.clientY - startY;
        const dist = Math.hypot(lastDx, lastDy);

        if (!lifted && dist > 4) {
          clearTimeout(holdTimer);
          enterLifted(lastDx, lastDy);
        }

        if (lifted) {
          if (ev.cancelable) ev.preventDefault();
          if (dist > 6) stretched = true;
          applyStretch(lastDx, lastDy);
        }
      }

      function cleanup(ev) {
        if (finished) return;
        if (ev && ev.pointerId !== undefined && ev.pointerId !== pointerId) return;
        finished = true;
        activePointerId = null;
        clearTimeout(holdTimer);
        el.classList.remove("is-pressing");

        if (captured) {
          try {
            el.releasePointerCapture(pointerId);
          } catch (_) {}
        }

        const heldLong = performance.now() - startTime >= 250;
        if (stretched || (lifted && heldLong)) {
          suppressClickUntil = performance.now() + 200;
        }

        if (lifted) {
          el.classList.remove("is-lifted");
          el.style.transform = "";
          el.style.setProperty("--lg-pull", "0");
          el.style.setProperty("--lg-glow-x", "50%");
          el.style.setProperty("--lg-glow-y", "50%");
          updateFilter(el);
        }

        window.removeEventListener("touchmove", onTouchMove, { passive: false });
        window.removeEventListener("pointermove", onMove, { passive: false });
        window.removeEventListener("pointerup", cleanup);
        window.removeEventListener("pointercancel", cleanup);
      }

      window.addEventListener("touchmove", onTouchMove, { passive: false });
      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", cleanup);
      window.addEventListener("pointercancel", cleanup);
    });
  }

  /**
   * Real-time width-following & lifting Liquid Glass pill bar (Nav & Tabs).
   */
  function attachPillBar(container, itemSelector, pillEl, onPick) {
    if (!container || !pillEl || container.dataset.lgPillBound) return;
    container.dataset.lgPillBound = "1";

    container.addEventListener("contextmenu", (e) => e.preventDefault());
    container.addEventListener("selectstart", (e) => e.preventDefault());
    container.querySelectorAll(itemSelector).forEach((item) => {
      item.setAttribute("draggable", "false");
      item.addEventListener("dragstart", (e) => e.preventDefault());
    });

    let suppressClickUntil = 0;
    let activePointerId = null;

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
      if (activePointerId !== null) return;
      if (e.pointerType === "mouse") e.preventDefault();

      const items = [...container.querySelectorAll(itemSelector)];
      if (!items.length) return;

      const cRect = container.getBoundingClientRect();
      const metrics = items.map((it) => {
        const r = it.getBoundingClientRect();
        const left = r.left - cRect.left;
        const width = r.width;
        return { el: it, left, width, right: left + width, center: left + width / 2 };
      });

      const pointerId = e.pointerId;
      activePointerId = pointerId;
      const startX = e.clientX;
      let lastClientX = startX;
      let lifted = false;
      let moved = false;
      let finished = false;
      let currentBest = null;
      let captured = false;

      function getHoveredMetric(localX) {
        for (const m of metrics) {
          if (localX >= m.left && localX <= m.right) return m;
        }
        let best = metrics[0];
        let bestDist = Infinity;
        for (const m of metrics) {
          const d = Math.abs(m.center - localX);
          if (d < bestDist) {
            bestDist = d;
            best = m;
          }
        }
        return best;
      }

      function positionPillAt(clientX) {
        const localX = clientX - cRect.left;
        const target = getHoveredMetric(localX);
        currentBest = target.el;

        const targetW = target.width;
        pillEl.style.width = `${targetW.toFixed(1)}px`;

        const pad = 5;
        const left = Math.max(
          pad,
          Math.min(cRect.width - targetW - pad, localX - targetW / 2)
        );
        pillEl.style.left = `${left.toFixed(1)}px`;

        items.forEach((it) => it.classList.toggle("active", it === currentBest));
        updateFilter(pillEl);
      }

      function enterLift(clientX) {
        if (lifted || finished) return;
        lifted = true;
        container.classList.add("is-pill-lifted");
        try {
          container.setPointerCapture(pointerId);
          captured = true;
        } catch (_) {}
        positionPillAt(clientX);
      }

      const holdTimer = setTimeout(() => enterLift(lastClientX), 110);

      function onTouchMove(ev) {
        if (!finished && lifted && ev.cancelable) {
          ev.preventDefault();
        }
      }

      function onMove(ev) {
        if (finished || ev.pointerId !== pointerId) return;
        lastClientX = ev.clientX;
        const dx = Math.abs(ev.clientX - startX);

        if (!lifted && dx > 4) {
          clearTimeout(holdTimer);
          enterLift(ev.clientX);
        }
        if (lifted) {
          if (ev.cancelable) ev.preventDefault();
          if (dx > 4) moved = true;
          positionPillAt(ev.clientX);
        }
      }

      function onUp(ev) {
        if (finished) return;
        if (ev && ev.pointerId !== undefined && ev.pointerId !== pointerId) return;
        finished = true;
        activePointerId = null;
        clearTimeout(holdTimer);

        if (captured) {
          try {
            container.releasePointerCapture(pointerId);
          } catch (_) {}
        }
        if (lifted) {
          container.classList.remove("is-pill-lifted");
          updateFilter(pillEl);
          if (moved || lifted) {
            suppressClickUntil = performance.now() + 200;
            if (currentBest && typeof onPick === "function") {
              onPick(currentBest);
            }
          }
        }
        window.removeEventListener("touchmove", onTouchMove, { passive: false });
        window.removeEventListener("pointermove", onMove, { passive: false });
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      }

      window.addEventListener("touchmove", onTouchMove, { passive: false });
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
