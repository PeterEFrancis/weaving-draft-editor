'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('cloth');
  const controls = ['diameter', 'warpTension', 'weftTension', 'bending', 'friction'];
  const endControls = ['warpEnds', 'weftEnds'];
  const viewButtons = [...document.querySelectorAll('[data-view]')];
  const camera = { yaw: 0, elevation: Math.PI / 2, zoom: 1 };
  const cells = [];
  let draft, sourceDraft, sourceYarns = null, yarnScale = 1, simulation = null, drag = null, renderer, worker = null, timer = null;
  let revision = 0, framePending = false, workerBusy = false, uploadRevision = 0, sizeEdited = false;
  let progressTimer;
  let renderedRows = 0, renderedCols = 0;
  let uploadedDraft = false;

  function resizedDraft(rows, cols) {
    return Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) =>
      sourceDraft[row % sourceDraft.length][col % sourceDraft[0].length]));
  }

  function resizedYarns(rows, cols) {
    if (!sourceYarns) return null;
    return Object.fromEntries([['warp', cols], ['weft', rows]].map(([kind, count]) =>
      [kind, Array.from({ length: count }, (_, i) => sourceYarns[kind][i % sourceYarns[kind].length])]));
  }

  function selectPattern(name) {
    uploadedDraft = false;
    const rows = sizeEdited && $('weft-count').checkValidity() ? Number($('weft-count').value) : draft?.length;
    const cols = sizeEdited && $('warp-count').checkValidity() ? Number($('warp-count').value) : draft?.[0].length;
    uploadRevision++;
    $('upload-error').hidden = true;
    $('pattern').querySelector('[value="custom"]').textContent = 'Custom drawdown';
    sourceYarns = null; yarnScale = 1;
    if (name === 'double-cloth') {
      draft = ClothWeavePresets.doubleCloth();
    } else if (name === 'deflected-double-cloth') {
      draft = ClothWeavePresets.deflectedDoubleCloth();
    } else if (name === 'huck') {
      // User's Huck Lace Pattern Draft reference: plain weave and float blocks.
      // Keep the complete five-end/five-pick checkerboard intact.
      const threading = [1, 3, 1, 3, 1, 2, 4, 2, 4, 2];
      const lifts = [[1, 4], [2, 3, 4], [1, 4], [2, 3, 4], [1, 4], [2, 3], [1, 3, 4], [2, 3], [1, 3, 4], [2, 3]];
      draft = Array.from({ length: 20 }, (_, row) => Array.from({ length: 20 }, (_, col) => lifts[row % lifts.length].includes(threading[col % threading.length])));
    } else {
      draft = Array.from({ length: 16 }, (_, row) => Array.from({ length: 16 }, (_, col) =>
        name === 'twill' ? (col - row + 16) % 4 < 2 :
        name === 'basket' ? (Math.floor(col / 2) + Math.floor(row / 2)) % 2 === 0 : (row + col) % 2 === 0));
    }
    sourceDraft = draft;
    draft = resizedDraft(sizeEdited ? rows : draft.length, sizeEdited ? cols : draft[0].length);
    refreshDraft();
    requestResult();
  }

  function refreshDraft() {
    const rows = draft.length, cols = draft[0].length;
    document.querySelector('.draft-counts').hidden = uploadedDraft;
    $('draft').hidden = uploadedDraft;
    document.querySelector('.legend').hidden = uploadedDraft;
    $('warp-count').value = cols;
    $('weft-count').value = rows;
    $('draft-size').textContent = `${cols} ends × ${rows} picks`;
    $('draft').style.setProperty('--draft-columns', cols);
    if (uploadedDraft || renderedRows !== rows || renderedCols !== cols) {
      $('draft').replaceChildren(); cells.length = 0;
      renderedRows = rows; renderedCols = cols;
    }
    if (!uploadedDraft && !cells.length) {
      for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.addEventListener('click', () => {
          uploadRevision++;
          $('upload-error').hidden = true;
          draft[row][col] = !draft[row][col];
          sourceDraft = draft.map(line => line.slice());
          sourceYarns = resizedYarns(rows, cols);
          $('pattern').value = 'custom';
          refreshDraft();
          requestResult();
        });
        $('draft').append(cell);
        cells.push(cell);
      }
    }
    const yarns = resizedYarns(rows, cols);
    $('diameter-label').textContent = yarns ? 'Yarn scale' : 'Yarn diameter';
    for (const kind of ['warp', 'weft']) {
      const colors = [...new Set(yarns?.[kind].map(yarn => yarn.color) || [])];
      document.querySelector(kind === 'warp' ? '.swatch' : '.swatch.weft').style.background =
        colors.length > 1 ? `linear-gradient(90deg, ${colors.map((color, i) => `${color} ${i * 100 / colors.length}% ${(i + 1) * 100 / colors.length}%`).join(',')})` : colors[0] || '';
    }
    cells.forEach((cell, i) => {
      const row = Math.floor(i / cols), col = i % cols, above = draft[row][col];
      for (const [kind, index] of [['warp', col], ['weft', row]]) {
        if (yarns) cell.style.setProperty('--' + kind, yarns[kind][index].color);
        else cell.style.removeProperty('--' + kind);
      }
      cell.setAttribute('aria-pressed', String(above));
      cell.setAttribute('aria-label', `Pick ${row + 1}, warp ${col + 1}: ${above ? 'warp' : 'weft'} on top`);
    });
  }

  function readOptions() {
    const options = Object.fromEntries(controls.map(id => [id, Number($(id).value)]));
    const yarns = resizedYarns(draft.length, draft[0].length);
    if (yarns) options.yarns = Object.fromEntries(Object.entries(yarns).map(([kind, threads]) =>
      [kind, threads.map(yarn => ({ color: yarn.color, thickness: yarn.thickness / yarnScale }))]));
    endControls.forEach(id => {
      options[id] = $(id).checked ? 'fixed' : 'connected';
      $(id + '-value').value = $(id).checked ? 'Fixed' : 'Connected';
    });
    $('diameter-value').value = options.diameter.toFixed(2) + ' × spacing';
    $('warpTension-value').value = options.warpTension.toFixed(2) + '×';
    $('weftTension-value').value = options.weftTension.toFixed(2) + '×';
    $('bending-value').value = options.bending.toFixed(2);
    $('friction-value').value = options.friction.toFixed(2);
    return options;
  }

  function setState(text, pending = false) {
    if ($('state').textContent !== text) $('state').textContent = text;
    $('state').dataset.pending = String(pending);
    $('state').dataset.released = String(Boolean(simulation));
    canvas.closest('.viewport').setAttribute('aria-busy', String(pending));
  }

  function showResult(result, final) {
    const { metrics } = result;
    // Transfer the solver snapshot directly to the mesh worker; the page only
    // updates controls and metrics while geometry is prepared in the background.
    renderer.setState({ ...result, final }, camera);
    const percent = value => (Math.abs(value) < .0005 ? '0.0' : (value * 100).toFixed(1)) + '%';
    $('warp-metric').textContent = percent(metrics.warpContraction);
    $('weft-metric').textContent = percent(metrics.weftContraction);
  }

  function finishUpdate(message, detail = '') {
    clearInterval(progressTimer);
    setState(message);
    $('update-timing').textContent = detail;
  }

  function requestResult() {
    const requestedAt = performance.now();
    const id = ++revision, options = readOptions();
    const snapshot = draft.map(row => row.slice());
    const large = draft.length * draft[0].length > 4096;
    let iterations = 0, previewDrawn = false, result = null;
    const elapsed = () => (performance.now() - requestedAt) / 1000;
    const updateTiming = () => {
      const stepCount = iterations ? ` · ${iterations} relaxation steps` : '';
      $('update-timing').textContent = `${Math.floor(elapsed())} s elapsed${stepCount}`;
    };
    clearTimeout(timer);
    clearInterval(progressTimer);
    if (workerBusy) { worker.terminate(); worker = null; workerBusy = false; }
    setState(large ? 'Preparing large draft…' : 'Preparing cloth…', true);
    $('update-timing').textContent = large ? 'Large drafts take longer to simulate' : 'Calculating…';
    progressTimer = setInterval(updateTiming, 1000);
    renderer.onRender = (renderedId, final) => {
      if (renderedId !== id) return;
      simulation = previewDrawn = true;
      if (final && result) {
        const { converged, visuallySettled } = result;
        $('state').dataset.converged = String(converged);
        $('state').dataset.visuallySettled = String(visuallySettled);
        finishUpdate(converged ? 'Settled preview' : visuallySettled ? 'Visually settled' : 'Preview ready',
          `Updated in ${elapsed().toFixed(1)} s`);
      } else if (!result) {
        setState('Settling cloth…', true);
      }
    };
    // Coalesce slider events, then animate real states from the worker.
    timer = setTimeout(() => {
      // Retain an idle worker so its solver stays compiled between adjustments.
      let current;
      try {
        current = worker || createClothWorker('assets/cloth-relaxation-worker.js?v=loom-shape-4',
          [installClothSimulation, installClothEquilibrium, startClothRelaxationWorker]);
      } catch {
        finishUpdate('Could not start the cloth simulator.');
        return;
      }
      worker = current;
      workerBusy = true;
      const fail = () => {
        if (id !== revision || worker !== current) return;
        current.terminate(); worker = null; workerBusy = false;
        finishUpdate('Could not update cloth. Change a setting to try again.');
      };
      current.onerror = event => { event.preventDefault(); fail(); };
      current.onmessage = ({ data }) => {
        if (id !== revision || worker !== current || data.id !== id) return;
        iterations = data.iterations;
        if (data.type === 'frame') {
          if (!previewDrawn) setState('Rendering 3D preview…', true);
          showResult(data, false);
          return;
        }
        if (data.type !== 'result') { fail(); return; }
        workerBusy = false;
        result = data;
        setState('Rendering final preview…', true);
        showResult(data, true);
      };
      current.postMessage({ id, draft: snapshot, options });
    }, 60);
  }

  function invalidate() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(() => {
      framePending = false;
      if (simulation) renderer.draw(null, camera);
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1);
    invalidate();
  }

  try {
    renderer = new ClothRenderer(canvas);
  } catch (error) {
    finishUpdate(error.message || 'Could not start the cloth viewer.');
    return;
  }

  $('pattern').addEventListener('change', () => selectPattern($('pattern').value));
  for (const id of ['warp-count', 'weft-count']) {
    $(id).addEventListener('input', () => {
      if (!$('warp-count').checkValidity() || !$('weft-count').checkValidity()) return;
      const rows = Number($('weft-count').value), cols = Number($('warp-count').value);
      if (rows === draft.length && cols === draft[0].length) return;
      uploadRevision++;
      $('upload-error').hidden = true;
      sizeEdited = true;
      draft = resizedDraft(rows, cols);
      refreshDraft();
      requestResult();
    });
    $(id).addEventListener('change', () => $(id).reportValidity());
  }
  function applyImportedDraft(imported, fallbackName) {
    uploadedDraft = true;
    sourceDraft = imported.draft;
    sourceYarns = imported.yarns || null;
    yarnScale = sourceYarns ? Math.max(...sourceYarns.warp.concat(sourceYarns.weft).map(yarn => yarn.thickness)) : 1;
    draft = resizedDraft(sourceDraft.length, sourceDraft[0].length);
    $('pattern').querySelector('[value="custom"]').textContent = 'Custom · ' + (imported.name || fallbackName);
    $('pattern').value = 'custom';
    refreshDraft();
    sizeEdited = $('warp-count').validity.valid && $('weft-count').validity.valid;
    requestResult();
  }

  async function receiveDraftFromTab(token) {
    const sender = window.opener;
    if (!sender) throw new Error('The Drafter tab is unavailable. Send the draft again.');
    window.opener = null;
    const { port1, port2 } = new MessageChannel();
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('The Drafter tab did not respond. Send the draft again.')), 15000);
        port1.onmessage = ({ data }) => resolve(data);
        // Local files have opaque origins. Only the request goes to the opener;
        // the draft itself travels on the dedicated port.
        sender.postMessage(token, location.protocol === 'file:' ? '*' : location.origin, [port2]);
      });
    } finally {
      clearTimeout(timer);
      port1.close();
    }
  }

  async function consumeDraftTransfer() {
    const url = new URL(window.location.href);
    const channel = url.searchParams.get('draftChannel'), token = url.searchParams.get('transfer');
    if (!channel && !token) return;
    const id = uploadRevision;
    try {
      const key = 'weaving-cross-editor-transfer.v1.' + token;
      let payload;
      if (channel) {
        payload = await receiveDraftFromTab(channel);
        if (id !== uploadRevision) return;
      } else {
        const raw = window.localStorage.getItem(key);
        if (!raw) throw new Error('The transferred draft is unavailable. Send it from the Drafter again.');
        const entry = JSON.parse(raw);
        if (entry?.payload && (!Number.isFinite(entry.createdAt) || Date.now() - entry.createdAt > 60 * 60 * 1000)) {
          throw new Error('The draft transfer has expired. Send it from the Drafter again.');
        }
        payload = entry?.payload ?? entry;
      }
      applyImportedDraft(ClothDraftImport.parse(JSON.stringify(payload)), 'Drafter draft');
      if (!channel) window.localStorage.removeItem(key);
      url.searchParams.delete(channel ? 'draftChannel' : 'transfer');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch (error) {
      if (id !== uploadRevision) return;
      $('upload-error').textContent = error.message || 'Could not open the transferred draft.';
      $('upload-error').hidden = false;
    }
  }

  $('upload-draft').addEventListener('click', () => $('draft-upload').click());
  $('draft-upload').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    const id = ++uploadRevision;
    $('upload-error').hidden = true;
    try {
      const imported = ClothDraftImport.parse(await file.text());
      if (id !== uploadRevision) return;
      applyImportedDraft(imported, file.name);
    } catch (error) {
      if (id !== uploadRevision) return;
      $('upload-error').textContent = error.message || 'Could not read that draft.';
      $('upload-error').hidden = false;
    }
  });
  controls.forEach(id => $(id).addEventListener('input', requestResult));
  endControls.forEach(id => $(id).addEventListener('change', requestResult));
  renderer.onError = () => {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    workerBusy = false;
    finishUpdate('Could not draw cloth.');
  };

  function cameraChanged() { viewButtons.forEach(button => button.setAttribute('aria-pressed', 'false')); invalidate(); }
  viewButtons.forEach(button => button.addEventListener('click', () => {
    const name = button.dataset.view;
    camera.yaw = name === 'oblique' ? -0.22 : 0;
    camera.elevation = name === 'top' ? Math.PI / 2 : name === 'edge' ? 0.12 : 0.87;
    camera.zoom = 1;
    cameraChanged(); button.setAttribute('aria-pressed', 'true');
  }));
  canvas.addEventListener('pointerdown', event => {
    drag = { x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    camera.yaw += (event.clientX - drag.x) * 0.008;
    camera.elevation = Math.max(0.06, Math.min(Math.PI / 2, camera.elevation + (event.clientY - drag.y) * 0.008));
    drag = { x: event.clientX, y: event.clientY }; cameraChanged();
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('wheel', event => {
    event.preventDefault(); camera.zoom = Math.max(0.65, Math.min(2.3, camera.zoom * Math.exp(-event.deltaY * 0.001))); invalidate();
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft') camera.yaw -= 0.1;
    if (event.key === 'ArrowRight') camera.yaw += 0.1;
    if (event.key === 'ArrowUp') camera.elevation += 0.08;
    if (event.key === 'ArrowDown') camera.elevation -= 0.08;
    if (['+', '='].includes(event.key)) camera.zoom *= 1.1;
    if (event.key === '-') camera.zoom /= 1.1;
    camera.elevation = Math.max(0.06, Math.min(Math.PI / 2, camera.elevation));
    camera.zoom = Math.max(0.65, Math.min(2.3, camera.zoom)); cameraChanged();
  });

  new ResizeObserver(resize).observe(canvas);
  resize();
  selectPattern('plain');
  consumeDraftTransfer();
})();
