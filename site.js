(() => {
  'use strict';

  // 1. Conditional polyfill (only loaded when native support is missing)
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
  }

  // 2. Single-tree responsive header measurement
  const header = document.querySelector('.site-header');
  const inner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');

  if (header && inner && menu) {
    let lastWidth = 0;

    const updateNavLayout = (forceMeasure = false) => {
      const currentWidth = header.clientWidth;
      const isWide = header.classList.contains('is-wide');

      if (!forceMeasure && !isWide && currentWidth <= lastWidth) {
        return;
      }
      lastWidth = currentWidth;

      const wasOpen = !isWide && menu.matches(':popover-open');
      if (wasOpen && typeof menu.hidePopover === 'function') {
        try {
          menu.hidePopover();
        } catch {
          // Ignore if polyfill not yet initialized
        }
      }

      header.classList.add('is-measuring', 'is-wide');
      menu.removeAttribute('popover');

      const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

      if (!fitsInline) {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        if (wasOpen && typeof menu.showPopover === 'function') {
          try {
            menu.showPopover();
          } catch {
            // Ignore
          }
        }
      }

      window.requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver((entries) => {
        const menuResized = entries.some((entry) => entry.target === menu);
        updateNavLayout(menuResized);
      });
      ro.observe(header);
      ro.observe(menu);
    } else {
      window.addEventListener('resize', () => updateNavLayout(true), { passive: true });
    }

    updateNavLayout(true);
  }

  // 3. Scroll progress fallback for browsers without scroll-driven animations
  const progressBar = document.getElementById('scroll-progress');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (
    progressBar &&
    !CSS.supports('animation-timeline', 'scroll()') &&
    !reducedMotion.matches
  ) {
    let ticking = false;
    const updateProgress = () => {
      ticking = false;
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      progressBar.style.transform = `scaleX(${ratio})`;
    };

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(updateProgress);
        }
      },
      { passive: true }
    );
    updateProgress();
  }

  // 4. Native <dialog> lightbox with closedby="any" + Safari fallback
  let lightboxDialog = null;
  let activeItems = [];
  let activeIndex = 0;

  const ensureLightbox = () => {
    if (lightboxDialog) return lightboxDialog;

    const dialog = document.createElement('dialog');
    dialog.id = 'lightbox';
    dialog.className = 'lightbox';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'lightbox-title');

    const head = document.createElement('div');
    head.className = 'lightbox-head';

    const title = document.createElement('h1');
    title.id = 'lightbox-title';
    title.textContent = 'Photograph';

    const controls = document.createElement('div');
    controls.className = 'lightbox-controls';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'lightbox-btn';
    prevBtn.dataset.lightboxPrev = '';
    prevBtn.textContent = '← Prev';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'lightbox-btn';
    nextBtn.dataset.lightboxNext = '';
    nextBtn.textContent = 'Next →';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lightbox-btn';
    closeBtn.dataset.lightboxClose = '';
    closeBtn.setAttribute('autofocus', '');
    closeBtn.textContent = 'Close ✕';

    controls.append(prevBtn, nextBtn, closeBtn);
    head.append(title, controls);

    const stage = document.createElement('div');
    stage.className = 'lightbox-stage';
    const img = document.createElement('img');
    img.alt = '';
    stage.append(img);

    const foot = document.createElement('div');
    foot.className = 'lightbox-foot';
    const meta = document.createElement('span');
    meta.className = 'lightbox-meta';
    const sourceLink = document.createElement('a');
    sourceLink.className = 'textlink';
    sourceLink.target = '_blank';
    sourceLink.rel = 'noopener noreferrer';
    sourceLink.textContent = 'View observation / source ↗';
    foot.append(meta, sourceLink);

    dialog.append(head, stage, foot);
    document.body.appendChild(dialog);

    closeBtn.addEventListener('click', () => dialog.close('close'));
    prevBtn.addEventListener('click', () => stepLightbox(-1));
    nextBtn.addEventListener('click', () => stepLightbox(1));

    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });

    dialog.addEventListener('keydown', (event) => {
      if (!dialog.open) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepLightbox(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepLightbox(1);
      }
    });

    // Fallback for browsers without closedby="any"
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, d) => {
        const r = d.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) {
          dialog.close('backdrop');
        }
      });
    }

    lightboxDialog = dialog;
    return dialog;
  };

  const renderLightboxItem = (item) => {
    if (!lightboxDialog || !item) return;
    const title = lightboxDialog.querySelector('#lightbox-title');
    const img = lightboxDialog.querySelector('.lightbox-stage img');
    const meta = lightboxDialog.querySelector('.lightbox-meta');
    const sourceLink = lightboxDialog.querySelector('.lightbox-foot a');
    const prevBtn = lightboxDialog.querySelector('[data-lightbox-prev]');
    const nextBtn = lightboxDialog.querySelector('[data-lightbox-next]');

    title.textContent = item.dataset.title || 'Field Photograph';
    img.src = item.dataset.full || item.querySelector('img')?.src || '';
    img.alt = item.querySelector('img')?.alt || item.dataset.title || '';
    meta.textContent = item.dataset.meta || '';

    const sourceUrl = item.dataset.source || '';
    if (sourceUrl) {
      sourceLink.href = sourceUrl;
      sourceLink.hidden = false;
    } else {
      sourceLink.removeAttribute('href');
      sourceLink.hidden = true;
    }

    const single = activeItems.length <= 1;
    prevBtn.hidden = single;
    nextBtn.hidden = single;
  };

  const stepLightbox = (delta) => {
    if (!activeItems.length) return;
    activeIndex = (activeIndex + delta + activeItems.length) % activeItems.length;
    renderLightboxItem(activeItems[activeIndex]);
  };

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-lightbox]');
    if (!trigger) return;

    event.preventDefault();
    const group = trigger.dataset.lightboxGroup || '';
    const selector = group
      ? `[data-lightbox][data-lightbox-group="${CSS.escape(group)}"]`
      : '[data-lightbox]';

    activeItems = Array.from(document.querySelectorAll(selector)).filter((el) => {
      const card = el.closest('[data-filter-item]');
      return !card || !card.hidden;
    });

    activeIndex = Math.max(0, activeItems.indexOf(trigger));
    const dialog = ensureLightbox();
    renderLightboxItem(activeItems[activeIndex] || trigger);
    if (!dialog.open) {
      dialog.showModal();
    }
  });

  // 5. Filter & Search Controller
  document.querySelectorAll('[data-filter-group]').forEach((groupEl) => {
    const buttons = Array.from(groupEl.querySelectorAll('.filter-btn[data-filter]'));
    const searchInput = groupEl.querySelector('[data-filter-search]');
    const countEl = groupEl.querySelector('[data-filter-count]');
    const emptyEl = groupEl.querySelector('[data-filter-empty]');
    const items = Array.from(groupEl.querySelectorAll('[data-filter-item]'));

    let currentFilter = 'all';

    const applyFilters = () => {
      const query = (searchInput?.value || '').trim().toLowerCase();
      let visibleCount = 0;

      items.forEach((item) => {
        const tags = (item.dataset.tags || '').toLowerCase().split(/\s+/).filter(Boolean);
        const matchesTag = currentFilter === 'all' || tags.includes(currentFilter);
        const matchesQuery = !query || item.textContent.toLowerCase().includes(query);
        const visible = matchesTag && matchesQuery;
        item.hidden = !visible;
        if (visible) visibleCount += 1;
      });

      if (countEl) {
        countEl.textContent = `${visibleCount} of ${items.length} shown`;
      }
      if (emptyEl) {
        emptyEl.hidden = visibleCount > 0;
      }
    };

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        currentFilter = (btn.dataset.filter || 'all').toLowerCase();
        buttons.forEach((other) => {
          other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
        });
        applyFilters();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', applyFilters);
    }

    applyFilters();
  });

  // 6. Copy-to-Clipboard (Email & BibTeX)
  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  };

  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-copy], [data-bibtex]');
    if (!btn) return;

    let text = btn.dataset.copy || '';
    if (!text && btn.dataset.bibtex) {
      const targetScript = document.getElementById(btn.dataset.bibtex);
      text = targetScript ? targetScript.textContent.trim() : '';
    }
    if (!text) return;

    const original = btn.dataset.label || btn.textContent;
    btn.dataset.label = original;

    try {
      await copyText(text);
      btn.classList.add('is-copied');
      btn.textContent = 'Copied ✓';
      window.setTimeout(() => {
        btn.classList.remove('is-copied');
        btn.textContent = original;
      }, 2000);
    } catch {
      btn.textContent = 'Copy unavailable';
      window.setTimeout(() => {
        btn.textContent = original;
      }, 2000);
    }
  });

  // 7. Print CV Summary Button
  document.addEventListener('click', (event) => {
    const printBtn = event.target.closest('[data-print-cv]');
    if (!printBtn) return;
    window.print();
  });

  // 8. Live iNaturalist Observations Loader (interests.html)
  const inatBtn = document.querySelector('[data-inat-load]');
  const inatGrid = document.getElementById('inat-live-grid');
  const inatStatus = document.getElementById('inat-live-status');

  if (inatBtn && inatGrid && inatStatus) {
    inatBtn.addEventListener('click', async () => {
      inatBtn.disabled = true;
      inatStatus.textContent = 'Fetching latest research-grade observations from iNaturalist…';

      try {
        const res = await fetch(
          'https://api.inaturalist.org/v1/observations?user_id=theivaprakashamhari&photos=true&quality_grade=research&per_page=6&order_by=observed_on'
        );
        if (!res.ok) throw new Error('Network error');
        const payload = await res.json();
        const results = Array.isArray(payload.results) ? payload.results : [];

        inatGrid.textContent = '';

        results.forEach((obs) => {
          const photo = obs.photos?.[0];
          if (!photo?.url) return;

          const largeUrl = photo.url.replace('square', 'large');
          const mediumUrl = photo.url.replace('square', 'medium');
          const commonName = obs.taxon?.preferred_common_name || obs.taxon?.name || 'Wildlife observation';
          const sciName = obs.taxon?.name || '';
          const place = obs.place_guess || 'Field observation';
          const obsDate = obs.observed_on || '';
          const obsUrl = `https://www.inaturalist.org/observations/${obs.id}`;
          const metaLine = [sciName, place, obsDate, 'CC BY 4.0'].filter(Boolean).join(' · ');

          const fig = document.createElement('figure');
          fig.className = 'photo-card';

          const trigger = document.createElement('button');
          trigger.type = 'button';
          trigger.className = 'lightbox-trigger';
          trigger.setAttribute('data-lightbox', '');
          trigger.setAttribute('data-lightbox-group', 'inat-live');
          trigger.setAttribute('data-title', commonName);
          trigger.setAttribute('data-meta', metaLine);
          trigger.setAttribute('data-full', largeUrl);
          trigger.setAttribute('data-source', obsUrl);

          const img = document.createElement('img');
          img.src = mediumUrl;
          img.alt = `${commonName} (${sciName}) photographed in ${place}`;
          img.loading = 'lazy';
          img.width = 500;
          img.height = 375;

          const hint = document.createElement('span');
          hint.className = 'photo-zoom-hint';
          hint.textContent = 'Expand ↗';

          trigger.append(img, hint);

          const cap = document.createElement('figcaption');
          const strong = document.createElement('strong');
          strong.textContent = commonName;
          const em = document.createElement('em');
          em.textContent = sciName;
          const info = document.createElement('span');
          info.textContent = [place, obsDate].filter(Boolean).join(' · ');

          const links = document.createElement('div');
          links.className = 'photo-card-links';
          const a = document.createElement('a');
          a.href = obsUrl;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = 'iNaturalist observation ↗';
          links.appendChild(a);

          cap.append(strong, em, info, links);
          fig.append(trigger, cap);
          inatGrid.appendChild(fig);
        });

        inatGrid.hidden = false;
        inatStatus.textContent = `Loaded ${results.length} recent research-grade observations from iNaturalist.`;
        inatBtn.textContent = 'Refresh live observations';
      } catch {
        inatStatus.textContent = 'Could not reach iNaturalist right now. Visit iNaturalist directly via the link below.';
      } finally {
        inatBtn.disabled = false;
      }
    });
  }

  // 9. Hero Vision Overlay Toggle
  const visionSwitch = document.getElementById('vision-mode');
  const visionCard = document.querySelector('.butterfly-inset');
  const visionMeta = document.querySelector('.vision-meta');

  if (visionSwitch && visionCard) {
    const syncVision = () => {
      const on = Boolean(visionSwitch.checked);
      visionCard.classList.toggle('is-vision-active', on);
      if (visionMeta) {
        visionMeta.hidden = !on;
      }
    };
    visionSwitch.addEventListener('change', syncVision);
    syncVision();
  }

  // 10. Interactive Crowd Forecast Lab
  const labRoot = document.getElementById('forecast-lab');
  if (labRoot) {
    const scenarioBtns = Array.from(labRoot.querySelectorAll('[data-lab-scenario]'));
    const confBtns = Array.from(labRoot.querySelectorAll('[data-lab-conf]'));
    const horizonSlider = document.getElementById('lab-horizon');
    const horizonOut = document.getElementById('lab-horizon-out');
    const peakSwitch = document.getElementById('lab-peak-aware');
    const svg = document.getElementById('lab-svg');
    const scrubOut = document.getElementById('lab-scrub');
    const readoutHorizon = document.getElementById('lab-readout-horizon');
    const readoutPeak = document.getElementById('lab-readout-peak');
    const readoutCov = document.getElementById('lab-readout-cov');

    const SCENARIOS = {
      beach: {
        label: 'Scheveningen Beach',
        maxY: 6500,
        base: 1400,
        amp: 3100,
        peakHour: 9,
        spread: 4.5,
        histNoise: [80, -60, 120, 40, -90, 50, 0],
        baseWidth: 260,
        growth: 52
      },
      stadium: {
        label: 'De Kuip Match Day',
        maxY: 16000,
        base: 2200,
        amp: 11200,
        peakHour: 11,
        spread: 2.3,
        histNoise: [-120, 90, -40, 180, 110, -70, 0],
        baseWidth: 520,
        growth: 135
      },
      sail: {
        label: 'SAIL Live Stream',
        maxY: 9500,
        base: 1900,
        amp: 5800,
        peakHour: 7,
        spread: 3.1,
        histNoise: [110, 40, -110, 160, -50, 90, 0],
        baseWidth: 340,
        growth: 85
      }
    };

    const CONF_SCALE = {
      80: 1.0,
      90: 1.32,
      95: 1.66
    };

    let state = {
      scenario: 'stadium',
      horizon: 12,
      conf: 90,
      peakAware: true
    };

    const padL = 52;
    const padR = 18;
    const padT = 20;
    const padB = 34;
    const width = 720;
    const height = 300;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const toX = (t) => padL + ((t + 6) / 30) * plotW;
    const toY = (val, maxY) => padT + (1 - Math.min(1, Math.max(0, val / maxY))) * plotH;

    const buildSeries = (cfg, horizon, conf, peakAware) => {
      const surgeAt = (t) => {
        const d = (t - cfg.peakHour) / cfg.spread;
        const morningSlope = Math.max(0, t + 6) * (cfg.base * 0.045);
        return Math.round(cfg.base + morningSlope + cfg.amp * Math.exp(-(d * d)));
      };

      const history = [];
      for (let t = -6; t <= 0; t += 1) {
        const idx = t + 6;
        history.push({ t, y: Math.max(100, surgeAt(t) + (cfg.histNoise[idx] || 0)) });
      }

      const forecast = [];
      const z = CONF_SCALE[conf] || 1.32;
      let maxTrue = 0;
      let underAtPeak = 0;

      for (let t = 0; t <= horizon; t += 1) {
        const truth = surgeAt(t);
        const d = (t - cfg.peakHour) / cfg.spread;
        const peakProximity = Math.exp(-(d * d));
        const symmetricLag = cfg.amp * 0.19 * peakProximity;
        const asymLift = peakAware ? cfg.amp * 0.16 * peakProximity : 0;
        const median = Math.round(truth - symmetricLag + asymLift);
        const halfW = Math.round((cfg.baseWidth + cfg.growth * Math.sqrt(t)) * z * (peakAware ? 1.04 : 0.94));
        const low = Math.max(0, median - halfW);
        const high = Math.min(cfg.maxY * 0.98, median + halfW);

        if (truth > maxTrue) {
          maxTrue = truth;
          underAtPeak = Math.max(0, ((truth - median) / truth) * 100);
        }

        forecast.push({ t, truth, median, low, high });
      }

      return { history, forecast, underAtPeak };
    };

    const syncSlider = () => {
      if (!horizonSlider) return;
      horizonSlider.style.setProperty('--attr-min', horizonSlider.min || '2');
      horizonSlider.style.setProperty('--attr-max', horizonSlider.max || '24');
      horizonSlider.style.setProperty('--control-value', horizonSlider.value);
      horizonSlider.setAttribute('aria-valuetext', `${horizonSlider.value} hours ahead`);
      if (horizonOut) {
        horizonOut.textContent = `${horizonSlider.value} hours`;
      }
    };

    let currentSeries = null;

    const updateScrub = (tTarget) => {
      if (!currentSeries || !scrubOut || !svg) return;
      const point = currentSeries.forecast.find((p) => p.t === tTarget) || currentSeries.forecast.at(-1);
      if (!point) return;

      const cfg = SCENARIOS[state.scenario];
      const cx = toX(point.t);
      const cy = toY(point.median, cfg.maxY);

      const scrubLine = svg.querySelector('#lab-scrub-line');
      const scrubDot = svg.querySelector('#lab-scrub-dot');
      if (scrubLine && scrubDot) {
        scrubLine.setAttribute('x1', cx.toFixed(1));
        scrubLine.setAttribute('x2', cx.toFixed(1));
        scrubLine.hidden = false;
        scrubDot.setAttribute('cx', cx.toFixed(1));
        scrubDot.setAttribute('cy', cy.toFixed(1));
        scrubDot.hidden = false;
      }

      const fmt = (n) => n.toLocaleString('en-US');
      scrubOut.textContent = `+${point.t}h ahead · Median ${fmt(point.median)} · ${state.conf}% band ${fmt(point.low)} to ${fmt(point.high)}`;
    };

    const renderChart = () => {
      const cfg = SCENARIOS[state.scenario];
      currentSeries = buildSeries(cfg, state.horizon, state.conf, state.peakAware);
      const { history, forecast, underAtPeak } = currentSeries;

      const histPath = history
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.t).toFixed(1)},${toY(p.y, cfg.maxY).toFixed(1)}`)
        .join(' ');

      const refPath = forecast
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.t).toFixed(1)},${toY(p.truth, cfg.maxY).toFixed(1)}`)
        .join(' ');

      const medPath = forecast
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.t).toFixed(1)},${toY(p.median, cfg.maxY).toFixed(1)}`)
        .join(' ');

      const upperPts = forecast.map((p) => `${toX(p.t).toFixed(1)},${toY(p.high, cfg.maxY).toFixed(1)}`);
      const lowerPts = forecast
        .slice()
        .reverse()
        .map((p) => `${toX(p.t).toFixed(1)},${toY(p.low, cfg.maxY).toFixed(1)}`);
      const bandPath = `M${upperPts.join(' L')} L${lowerPts.join(' L')} Z`;

      svg.querySelector('#lab-band-path')?.setAttribute('d', bandPath);
      svg.querySelector('#lab-history-path')?.setAttribute('d', histPath);
      svg.querySelector('#lab-ref-path')?.setAttribute('d', refPath);
      svg.querySelector('#lab-median-path')?.setAttribute('d', medPath);

      const yTopLabel = svg.querySelector('#lab-y-top');
      const yMidLabel = svg.querySelector('#lab-y-mid');
      if (yTopLabel) yTopLabel.textContent = `${Math.round(cfg.maxY / 1000)}k`;
      if (yMidLabel) yMidLabel.textContent = `${Math.round(cfg.maxY / 2000)}k`;

      if (readoutHorizon) readoutHorizon.textContent = `${state.horizon} hours`;
      if (readoutPeak) readoutPeak.textContent = `${underAtPeak.toFixed(1)}%`;
      if (readoutCov) {
        const cov = state.peakAware ? Math.min(98, state.conf + 2) : Math.max(72, state.conf - 5);
        readoutCov.textContent = `${cov}% empirical`;
      }

      updateScrub(Math.min(state.horizon, Math.max(1, Math.round(state.horizon * 0.65))));
    };

    scenarioBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.scenario = btn.dataset.labScenario || 'stadium';
        scenarioBtns.forEach((other) => other.setAttribute('aria-pressed', other === btn ? 'true' : 'false'));
        renderChart();
      });
    });

    confBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.conf = Number(btn.dataset.labConf || 90);
        confBtns.forEach((other) => other.setAttribute('aria-pressed', other === btn ? 'true' : 'false'));
        renderChart();
      });
    });

    horizonSlider?.addEventListener('input', () => {
      state.horizon = Number(horizonSlider.value || 12);
      syncSlider();
      renderChart();
    });

    peakSwitch?.addEventListener('change', () => {
      state.peakAware = Boolean(peakSwitch.checked);
      renderChart();
    });

    const handleScrubPointer = (event) => {
      if (!svg || !currentSeries) return;
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const svgX = ((event.clientX - rect.left) / rect.width) * width;
      const rawT = Math.round(((svgX - padL) / plotW) * 30 - 6);
      const clampedT = Math.max(0, Math.min(state.horizon, rawT));
      updateScrub(clampedT);
    };

    svg?.addEventListener('pointermove', handleScrubPointer);
    svg?.addEventListener('pointerdown', handleScrubPointer);

    syncSlider();
    renderChart();
  }
})();
