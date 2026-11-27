/* ==========================================================================
   Glisse Glass — Clean Optical Refraction & In-Place Elastic Stretch Engine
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

          // Smooth wide bezel refraction so text bends cleanly inside bars/logos
          const t = Math.max(0, Math.min(1, 1 - depth / Math.max(1, bezel)));
          const rimMag = Math.pow(t, 1.35);

          // Gentle convex center magnification across whole pill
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

    let scale = 24;
    let blur = 2.0;
    let bezel = 18;
    let dome = 0.16;
    let sat = 1.12;

    if (kind === "logo" || kind === "bar") {
      // Crystal-clear Liquid Glass: minimal blur so scrolled text bends visibly!
      scale = isLifted ? 36 : 30;
      blur = isLifted ? 0.55 : 1.05;
      bezel = Math.min(h * 0.48, 22);
      dome = isLifted ? 0.30 : 0.20;
      sat = 1.12;
    } else if (kind === "button") {
      scale = isLifted ? 34 : 24;
      blur = isLifted ? 0.6 : 1.6;
      bezel = Math.min(h * 0.46, 18);
      dome = isLifted ? 0.28 : 0.15;
      sat = 1.12;
    } else if (kind === "lens") {
      scale = isLifted ? 32 : 20;
      blur = isLifted ? 0.45 : 1.1;
      bezel = Math.min(h * 0.48, 18);
      dome = isLifted ? 0.34 : 0.18;
      sat = 1.14;
    } else if (kind === "card") {
      scale = 24;
      blur = 4.2;
      bezel = 20;
      dome = 0.06;
      sat = 1.08;
    }

    // Quantize width slightly (3px steps) so real-time pill morphing stays 60fps
    const qw = Math.round(w / 3) * 3;
    const qh = Math.round(h / 2) * 2;
    const sig = `${qw}x${qh}:${scale}:${blur}:${isLifted ? 1 : 0}`;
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
      <feColorMatrix in="blurred" type="saturate" values="${sat}" />
    `;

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
   * In-place elastic stretchable Liquid Glass button / logo.
   * Anchors element in its spot, stretches toward pull direction,
   * and smoothly brightens with clean white glass sheen as pull grows.
   */
  function attachPullable(el, options = {}) {
    if (!el || el.dataset.lgPullBound) return;
    el.dataset.lgPullBound = "1";
    el.classList.add("lg-pullable");
    el.setAttribute("draggable", "false");

    // Prevent native HTML5 link-drag from cancelling pointer drag!
    el.addEventListener("dragstart", (e) => e.preventDefault());

    const holdDelay = options.holdDelay ?? 110;
    const maxAnchorShift = options.maxAnchorShift ?? 7;
    const maxStretchX = options.maxStretchX ?? 0.14;
    const maxStretchY = options.maxStretchY ?? 0.12;
    const pullRange = options.pullRange ?? 85;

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
      const pointerId = e.pointerId;

      let lifted = false;
      let stretched = false;
      let finished = false;
      let captured = false;

      el.classList.add("is-pressing");

      function applyStretch(dx, dy) {
        const dist = Math.hypot(dx, dy);
        // Normalized pull strength 0..1 (base 0.22 on hold, smoothly up to 1.0)
        const p = Math.min(1, 0.22 + (dist / pullRange) * 0.78);
        const nx = Math.tanh(dx / 55);
        const ny = Math.tanh(dy / 55);

        // Stay anchored in place (tiny 0..7px lean toward pull side)
        const tx = nx * maxAnchorShift;
        const ty = ny * (maxAnchorShift * 0.75);

        // Elastic volume-preserving stretch along drag axes
        const ax = Math.abs(nx);
        const ay = Math.abs(ny);
        const sx = 1.03 + ax * maxStretchX - ay * 0.025;
        const sy = 1.03 + ay * maxStretchY - ax * 0.025;

        el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        el.style.setProperty("--lg-pull", p.toFixed(3));
        el.style.setProperty("--lg-glow-x", `${(50 + nx * 36).toFixed(1)}%`);
        el.style.setProperty("--lg-glow-y", `${(50 + ny * 36).toFixed(1)}%`);
      }

      function enterLifted(dx = 0, dy = 0) {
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

      const holdTimer = setTimeout(() => enterLifted(0, 0), holdDelay);

      function onMove(ev) {
        if (finished) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const dist = Math.hypot(dx, dy);

        if (!lifted && dist > 4) {
          clearTimeout(holdTimer);
          enterLifted(dx, dy);
        }

        if (lifted) {
          if (ev.cancelable) ev.preventDefault();
          if (dist > 6) stretched = true;
          applyStretch(dx, dy);
        }
      }

      function cleanup() {
        if (finished) return;
        finished = true;
        clearTimeout(holdTimer);
        el.classList.remove("is-pressing");

        if (captured) {
          try {
            el.releasePointerCapture(pointerId);
          } catch (_) {}
        }

        const heldLong = performance.now() - startTime >= 260;
        if (stretched || (lifted && heldLong)) {
          suppressClickUntil = performance.now() + 180;
        }

        if (lifted) {
          el.classList.remove("is-lifted");
          el.style.transform = "";
          el.style.setProperty("--lg-pull", "0");
          el.style.setProperty("--lg-glow-x", "50%");
          el.style.setProperty("--lg-glow-y", "50%");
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
   * Real-time morphing & lifting Liquid Glass pill bar (Nav & Segmented Tabs).
   * Bubble smoothly interpolates both position AND width in real time as it slides!
   */
  function attachPillBar(container, itemSelector, pillEl, onPick) {
    if (!container || !pillEl || container.dataset.lgPillBound) return;
    container.dataset.lgPillBound = "1";

    container.querySelectorAll(itemSelector).forEach((item) => {
      item.setAttribute("draggable", "false");
      item.addEventListener("dragstart", (e) => e.preventDefault());
    });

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

      const cRect = container.getBoundingClientRect();
      const metrics = items.map((it) => {
        const r = it.getBoundingClientRect();
        const left = r.left - cRect.left;
        const width = r.width;
        return { el: it, left, width, center: left + width / 2 };
      });

      const startX = e.clientX;
      const pointerId = e.pointerId;
      let lifted = false;
      let moved = false;
      let currentBest = null;
      let captured = false;

      // Compute continuous interpolated width & clamped left based on pointer X
      function positionPillAt(clientX) {
        const localX = clientX - cRect.left;
        const clampedCenter = Math.max(
          metrics[0].center,
          Math.min(metrics[metrics.length - 1].center, localX)
        );

        // Interpolate width between the two neighboring tabs in real time!
        let interpWidth = metrics[0].width;
        for (let i = 0; i < metrics.length - 1; i++) {
          const a = metrics[i];
          const b = metrics[i + 1];
          if (clampedCenter >= a.center && clampedCenter <= b.center) {
            const span = Math.max(1, b.center - a.center);
            const t = (clampedCenter - a.center) / span;
            interpWidth = a.width + (b.width - a.width) * t;
            break;
          }
        }
        if (clampedCenter >= metrics[metrics.length - 1].center) {
          interpWidth = metrics[metrics.length - 1].width;
        }

        const pad = 5;
        const left = Math.max(
          pad,
          Math.min(cRect.width - interpWidth - pad, localX - interpWidth / 2)
        );

        pillEl.style.width = `${interpWidth.toFixed(1)}px`;
        pillEl.style.left = `${left.toFixed(1)}px`;
        updateFilter(pillEl);

        // Find nearest item under pill center
        const pillCenter = left + interpWidth / 2;
        let best = metrics[0];
        let bestDist = Infinity;
        for (const m of metrics) {
          const d = Math.abs(m.center - pillCenter);
          if (d < bestDist) {
            bestDist = d;
            best = m;
          }
        }
        currentBest = best.el;
        items.forEach((it) => it.classList.toggle("active", it === currentBest));
      }

      function enterLift(clientX) {
        if (lifted) return;
        lifted = true;
        container.classList.add("is-pill-lifted");
        try {
          container.setPointerCapture(pointerId);
          captured = true;
        } catch (_) {}
        positionPillAt(clientX);
      }

      const holdTimer = setTimeout(() => enterLift(startX), 110);

      function onMove(ev) {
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

      function onUp() {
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
