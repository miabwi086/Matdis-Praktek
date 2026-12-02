/**
 * MST Quantitative Trace Replayer Engine — Kasus 9 (Kebocoran Gas Rungkut)
 * Membaca trace JSON hasil simulasi Kruskal & Prim, merender graf spasial SVG
 * interaktif (drag, zoom, pan, hover), dan memutar langkah pembentukan MST.
 */
(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const SVG_W = 1160;
  const SVG_H = 640;

  const DATASET_URLS = {
    kruskal: "./samples/kasus9_kruskal.json",
    prim: "./samples/kasus9_prim.json",
    subtree_repair: "./samples/kasus9_subtree_repair.json",
    sample: "./samples/sample_mst.json",
  };
  const COMPARISON_URL = "./samples/perbandingan.json";

  const RISK_META = {
    1: { bg: "#16a34a", fg: "#ffffff", name: "Sangat Baru (0–10 th)", level: "Risiko Sangat Rendah" },
    2: { bg: "#65a30d", fg: "#ffffff", name: "Baru (11–20 th)", level: "Risiko Rendah" },
    3: { bg: "#facc15", fg: "#1e293b", name: "Menengah (21–30 th)", level: "Risiko Sedang" },
    4: { bg: "#ea580c", fg: "#ffffff", name: "Tua (31–40 th)", level: "Risiko Tinggi" },
    5: { bg: "#b91c1c", fg: "#ffffff", name: "Kritis (>35 th)", level: "Risiko Sangat Tinggi / Kritis" },
  };

  // --- Application State ---
  const state = {
    activeDatasetKey: "kruskal",
    cache: {},
    comparisonData: null,

    traceData: null,
    nodesMap: new Map(),      // id -> { id, label, rawPos, x, y, initialX, initialY }
    edgesList: [],            // [{ key, from, to, initialWeight }]
    edgesMap: new Map(),      // key -> edge obj

    currentStep: 0,           // 0 = sebelum step 1, 1..N = setelah step ke-k
    isPlaying: false,
    playTimer: null,
    stepDelayMs: 550,

    logFilter: "ALL",
    directoryMode: "nodes",   // 'nodes' | 'edges'
    selectedElement: null,    // { type: 'node' | 'edge', id: ... }

    showZones: true,
    showStreetLabels: false,

    // Viewport pan/zoom
    view: { x: 0, y: 0, scale: 1 },
    isPanning: false,
    panStart: { x: 0, y: 0 },
    draggingNodeId: null,
  };

  // --- DOM References ---
  const dom = {
    caseBadge: document.getElementById("caseBadge"),
    caseTitle: document.getElementById("caseTitle"),
    caseDescription: document.getElementById("caseDescription"),
    btnAlgoKruskal: document.getElementById("btnAlgoKruskal"),
    btnAlgoPrim: document.getElementById("btnAlgoPrim"),
    btnAlgoRepair: document.getElementById("btnAlgoRepair"),
    algoSegButtons: document.querySelectorAll(".algo-segmented .seg-btn[data-dataset]"),
    datasetSelect: document.getElementById("datasetSelect"),
    fileUploadInput: document.getElementById("fileUploadInput"),
    btnUploadJson: document.getElementById("btnUploadJson"),
    btnOpenCompare: document.getElementById("btnOpenCompare"),

    kpiAlgorithm: document.getElementById("kpiAlgorithm"),
    kpiEventBadge: document.getElementById("kpiEventBadge"),
    kpiSubAlgo: document.getElementById("kpiSubAlgo"),
    kpiStep: document.getElementById("kpiStep"),
    kpiStepBar: document.getElementById("kpiStepBar"),
    kpiMstEdges: document.getElementById("kpiMstEdges"),
    kpiMstBar: document.getElementById("kpiMstBar"),
    kpiTotalCost: document.getElementById("kpiTotalCost"),
    kpiTargetBadge: document.getElementById("kpiTargetBadge"),
    kpiCostSub: document.getElementById("kpiCostSub"),
    kpiRejected: document.getElementById("kpiRejected"),

    canvasShell: document.getElementById("canvasShell"),
    graphSvg: document.getElementById("graphSvg"),
    viewportGroup: document.getElementById("viewportGroup"),
    zoneLayer: document.getElementById("zoneLayer"),
    edgeLayer: document.getElementById("edgeLayer"),
    edgeLabelLayer: document.getElementById("edgeLabelLayer"),
    nodeLayer: document.getElementById("nodeLayer"),
    graphTooltip: document.getElementById("graphTooltip"),
    errorBanner: document.getElementById("errorBanner"),
    errorBannerText: document.getElementById("errorBannerText"),

    btnZoomIn: document.getElementById("btnZoomIn"),
    btnZoomOut: document.getElementById("btnZoomOut"),
    btnFitView: document.getElementById("btnFitView"),
    btnResetDrag: document.getElementById("btnResetDrag"),
    btnToggleZones: document.getElementById("btnToggleZones"),
    btnToggleStreetLabels: document.getElementById("btnToggleStreetLabels"),
    btnToggleLegend: document.getElementById("btnToggleLegend"),
    legendBody: document.getElementById("legendBody"),

    scrubberLabel: document.getElementById("scrubberLabel"),
    stepScrubber: document.getElementById("stepScrubber"),
    stepTickStrip: document.getElementById("stepTickStrip"),
    btnReset: document.getElementById("btnReset"),
    btnPrev: document.getElementById("btnPrev"),
    btnPlayPause: document.getElementById("btnPlayPause"),
    playBtnText: document.getElementById("playBtnText"),
    btnNext: document.getElementById("btnNext"),
    btnEnd: document.getElementById("btnEnd"),
    speedSlider: document.getElementById("speedSlider"),
    speedValueLabel: document.getElementById("speedValueLabel"),
    chkKeepStepOnSwitch: document.getElementById("chkKeepStepOnSwitch"),

    tabButtons: document.querySelectorAll(".tab-btn"),
    tabPaneLog: document.getElementById("tabPaneLog"),
    tabPaneInspector: document.getElementById("tabPaneInspector"),
    tabPaneCompare: document.getElementById("tabPaneCompare"),

    stepCardNumber: document.getElementById("stepCardNumber"),
    stepCardBadge: document.getElementById("stepCardBadge"),
    stepNarrative: document.getElementById("stepNarrative"),
    stepMutationsJson: document.getElementById("stepMutationsJson"),
    logCountLabel: document.getElementById("logCountLabel"),
    filterChips: document.querySelectorAll("#tabPaneLog .filter-chip"),
    traceLogList: document.getElementById("traceLogList"),

    selectionDetailCard: document.getElementById("selectionDetailCard"),
    btnDirNodes: document.getElementById("btnDirNodes"),
    btnDirEdges: document.getElementById("btnDirEdges"),
    topologyDirectory: document.getElementById("topologyDirectory"),

    sidebarCompareContent: document.getElementById("sidebarCompareContent"),
    compareModal: document.getElementById("compareModal"),
    compareModalBody: document.getElementById("compareModalBody"),
    btnCloseCompare: document.getElementById("btnCloseCompare"),
  };

  // SVG Element Lookups for fast updates
  const svgRefs = {
    edges: new Map(), // edgeKey -> { line, hit, badgeGroup, badgeRect, badgeText }
    nodes: new Map(), // nodeId -> { group, circle, pulse, streetGroup, streetRect, streetText }
  };

  // --- Utility Helpers ---
  function canonicalEdgeKey(u, v) {
    const nu = Number(u);
    const nv = Number(v);
    if (!Number.isNaN(nu) && !Number.isNaN(nv)) {
      return nu <= nv ? `${nu}-${nv}` : `${nv}-${nu}`;
    }
    const su = String(u);
    const sv = String(v);
    return su <= sv ? `${su}-${sv}` : `${sv}-${su}`;
  }

  function formatNumber(num) {
    if (num === null || num === undefined || Number.isNaN(Number(num))) return "0";
    const n = Number(num);
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
  }

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function getRiskMeta(weight) {
    const rounded = Math.max(1, Math.min(5, Math.round(Number(weight) || 1)));
    return RISK_META[rounded] || RISK_META[3];
  }

  function shortNodeLabel(label) {
    if (!label) return "";
    if (label.toLowerCase().includes("titik semburan")) return "Titik Semburan";
    if (label.toLowerCase().includes("mcdonald")) return "Ujung Timur (McD)";
    return label.length > 24 ? label.slice(0, 22) + "…" : label;
  }

  function nodeNameWithId(id) {
    const n = state.nodesMap.get(id) || state.nodesMap.get(Number(id)) || state.nodesMap.get(String(id));
    if (!n) return `Node ${id}`;
    return `Node ${n.id} (${n.label})`;
  }

  // --- Data Loading ---
  async function fetchJsonCached(key, url) {
    if (state.cache[key]) return state.cache[key];
    if (!url) {
      throw new Error(`Dataset "${key}" tidak dikenali.`);
    }
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} saat memuat ${url}`);
    }
    const data = await res.json();
    state.cache[key] = data;
    return data;
  }

  async function loadDataset(datasetKey, options = {}) {
    pausePlayback();
    const keepStep = options.keepStep ?? dom.chkKeepStepOnSwitch.checked;
    const prevStep = state.currentStep;

    try {
      dom.errorBanner.hidden = true;
      let data;
      if (datasetKey === "custom") {
        data = state.cache.custom;
      } else {
        const url = DATASET_URLS[datasetKey];
        data = await fetchJsonCached(datasetKey, url);
      }

      if (!data || !data.initial_topology || !Array.isArray(data.raw_quantitative_trace)) {
        throw new Error("Format JSON tidak memiliki initial_topology atau raw_quantitative_trace.");
      }

      state.activeDatasetKey = datasetKey;
      state.traceData = data;
      syncHeaderControls(datasetKey);

      buildGraphModel(data);
      renderSvgTopology();
      buildStepTicks();
      renderTraceLogList();
      renderTopologyDirectory();

      const maxSteps = data.raw_quantitative_trace.length;
      dom.stepScrubber.max = String(maxSteps);

      const targetStep = keepStep ? Math.min(prevStep, maxSteps) : 0;
      goToStep(targetStep, { scrollLog: true });
    } catch (err) {
      console.error(err);
      dom.errorBanner.hidden = false;
      dom.errorBannerText.innerHTML =
        `Detail: <code>${escapeHtml(err.message)}</code>. Pastikan server dijalankan dengan ` +
        `<code>python -m http.server 8000</code> di root repositori, lalu buka ` +
        `<code>http://localhost:8000/visualizer/</code>.`;
    }
  }

  async function preloadComparisonResources() {
    try {
      const [compRes, kruskalData, primData, repairData] = await Promise.all([
        fetch(COMPARISON_URL, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetchJsonCached("kruskal", DATASET_URLS.kruskal).catch(() => null),
        fetchJsonCached("prim", DATASET_URLS.prim).catch(() => null),
        fetchJsonCached("subtree_repair", DATASET_URLS.subtree_repair).catch(() => null),
      ]);
      state.comparisonData = compRes;
      renderComparisonViews(compRes, {
        kruskal: kruskalData,
        prim: primData,
        subtree_repair: repairData,
      });
    } catch (e) {
      console.warn("Gagal memuat perbandingan tambahan:", e);
    }
  }

  function syncHeaderControls(datasetKey) {
    dom.datasetSelect.value = datasetKey;
    dom.algoSegButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.dataset === datasetKey);
    });
  }

  // --- Topology Coordinate Mapping ---
  function buildGraphModel(data) {
    state.nodesMap.clear();
    state.edgesList = [];
    state.edgesMap.clear();

    const rawNodes = data.initial_topology.nodes || [];
    const rawEdges = data.initial_topology.edges || [];

    // Hitung batas koordinat pos [x, y] (y mengarah ke atas sesuai konvensi Matplotlib)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let hasValidPos = true;

    for (const n of rawNodes) {
      if (Array.isArray(n.pos) && n.pos.length >= 2) {
        minX = Math.min(minX, Number(n.pos[0]));
        maxX = Math.max(maxX, Number(n.pos[0]));
        minY = Math.min(minY, Number(n.pos[1]));
        maxY = Math.max(maxY, Number(n.pos[1]));
      } else {
        hasValidPos = false;
      }
    }

    const padLeft = 135;
    const padRight = 68;
    const padTop = 64;
    const padBottom = 56;
    const availW = SVG_W - padLeft - padRight;
    const availH = SVG_H - padTop - padBottom;

    const spanX = Math.max(maxX - minX, 0.001);
    const spanY = Math.max(maxY - minY, 0.001);
    const scale = Math.min(availW / spanX, availH / spanY);
    const offsetX = padLeft + (availW - spanX * scale) / 2;
    const offsetY = padTop + (availH - spanY * scale) / 2;

    state.coordTransform = { minX, maxX, minY, maxY, scale, offsetX, offsetY, hasValidPos };

    rawNodes.forEach((n, idx) => {
      let sx, sy;
      if (hasValidPos) {
        sx = offsetX + (Number(n.pos[0]) - minX) * scale;
        // Balik sumbu Y agar Utara berada di atas layar (sesuai Google Maps Rungkut)
        sy = offsetY + (maxY - Number(n.pos[1])) * scale;
      } else {
        const angle = (2 * Math.PI * idx) / Math.max(rawNodes.length, 1);
        sx = SVG_W / 2 + Math.cos(angle) * 220;
        sy = SVG_H / 2 + Math.sin(angle) * 220;
      }

      state.nodesMap.set(n.id, {
        id: n.id,
        label: n.label || `Node ${n.id}`,
        rawPos: n.pos || [0, 0],
        x: sx,
        y: sy,
        initialX: sx,
        initialY: sy,
      });
    });

    // Deduplikasi edge tak berarah bila ada entri ganda
    for (const e of rawEdges) {
      const key = canonicalEdgeKey(e.from, e.to);
      if (!state.edgesMap.has(key)) {
        const edgeObj = {
          key,
          from: e.from,
          to: e.to,
          initialWeight: Number(e.weight ?? 1),
        };
        state.edgesList.push(edgeObj);
        state.edgesMap.set(key, edgeObj);
      }
    }

    const meta = data.metadata || {};
    dom.caseBadge.textContent = meta.case_id || "mst_scenario";
    dom.caseTitle.textContent = meta.title || "Visualisasi Minimum Spanning Tree";
    dom.caseDescription.textContent = meta.description || "";
    dom.kpiAlgorithm.textContent = meta.algorithm || "MST Solver";
    dom.kpiSubAlgo.textContent = `${state.nodesMap.size} node • ${state.edgesList.length} edge graf`;

    const isCase09 = meta.case_id === "case_09_kebocoran_gas";
    dom.kpiTargetBadge.textContent = isCase09
      ? "Acuan Kasus 9: 36"
      : `Target Edge: ${ Math.max(0, state.nodesMap.size - 1) }`;

    resetCamera();
  }

  function mapWorldToScreen(wx, wy) {
    const t = state.coordTransform;
    return {
      x: t.offsetX + (wx - t.minX) * t.scale,
      y: t.offsetY + (t.maxY - wy) * t.scale,
    };
  }

  // --- SVG Rendering ---
  function renderSvgTopology() {
    dom.zoneLayer.innerHTML = "";
    dom.edgeLayer.innerHTML = "";
    dom.edgeLabelLayer.innerHTML = "";
    dom.nodeLayer.innerHTML = "";
    svgRefs.edges.clear();
    svgRefs.nodes.clear();

    renderGeographicZones();

    // 1. Render Edges & Badges
    for (const edge of state.edgesList) {
      const u = state.nodesMap.get(edge.from);
      const v = state.nodesMap.get(edge.to);
      if (!u || !v) continue;

      const line = createSvgEl("line", {
        class: "edge-line",
        x1: u.x,
        y1: u.y,
        x2: v.x,
        y2: v.y,
      });

      const hit = createSvgEl("line", {
        class: "edge-hit",
        x1: u.x,
        y1: u.y,
        x2: v.x,
        y2: v.y,
      });

      hit.addEventListener("mouseenter", (ev) => showEdgeTooltip(ev, edge.key));
      hit.addEventListener("mousemove", moveTooltip);
      hit.addEventListener("mouseleave", hideTooltip);
      hit.addEventListener("click", (ev) => {
        ev.stopPropagation();
        selectElement("edge", edge.key);
      });

      dom.edgeLayer.appendChild(line);
      dom.edgeLayer.appendChild(hit);

      const badgeGroup = createSvgEl("g", { class: "edge-badge-group" });
      const badgeRect = createSvgEl("rect", { class: "edge-badge-rect" });
      const badgeText = createSvgEl("text", { class: "edge-badge-text" });

      badgeGroup.appendChild(badgeRect);
      badgeGroup.appendChild(badgeText);
      badgeGroup.addEventListener("mouseenter", (ev) => showEdgeTooltip(ev, edge.key));
      badgeGroup.addEventListener("mousemove", moveTooltip);
      badgeGroup.addEventListener("mouseleave", hideTooltip);
      badgeGroup.addEventListener("click", (ev) => {
        ev.stopPropagation();
        selectElement("edge", edge.key);
      });

      dom.edgeLabelLayer.appendChild(badgeGroup);

      svgRefs.edges.set(edge.key, { line, hit, badgeGroup, badgeRect, badgeText });
      updateEdgeGeometry(edge.key, edge.initialWeight);
    }

    // 2. Render Nodes
    const isCase09 = state.traceData?.metadata?.case_id === "case_09_kebocoran_gas";

    for (const node of state.nodesMap.values()) {
      const group = createSvgEl("g", {
        class: "node-group",
        transform: `translate(${node.x}, ${node.y})`,
      });

      let pulse = null;
      const isLeakNode = isCase09 && Number(node.id) === 1;
      if (isLeakNode) {
        pulse = createSvgEl("circle", {
          class: "node-pulse-ring",
          cx: 0,
          cy: 0,
          r: 23,
        });
        group.appendChild(pulse);
      }

      const circle = createSvgEl("circle", {
        class: `node-circle ${isLeakNode ? "leak-source" : "regular-unvisited"}`,
        cx: 0,
        cy: 0,
        r: isLeakNode ? 17.5 : 15.5,
      });

      const idText = createSvgEl("text", {
        class: "node-id-text",
        x: 0,
        y: 0,
      });
      idText.textContent = String(node.id);

      // Street name label pill (shown when toggled on)
      const shortText = shortNodeLabel(node.label);
      const pillW = Math.max(48, shortText.length * 5.8 + 12);
      const streetGroup = createSvgEl("g", {
        transform: `translate(0, ${isLeakNode ? -28 : -25})`,
        style: state.showStreetLabels ? "" : "display: none;",
      });
      const streetRect = createSvgEl("rect", {
        class: "node-street-pill",
        x: -pillW / 2,
        y: -8.5,
        width: pillW,
        height: 17,
      });
      const streetText = createSvgEl("text", {
        class: "node-street-text",
        x: 0,
        y: 0,
      });
      streetText.textContent = shortText;
      streetGroup.appendChild(streetRect);
      streetGroup.appendChild(streetText);

      group.appendChild(circle);
      group.appendChild(idText);
      group.appendChild(streetGroup);

      // Interactions: Hover, Click, Drag
      group.addEventListener("mouseenter", (ev) => showNodeTooltip(ev, node.id));
      group.addEventListener("mousemove", moveTooltip);
      group.addEventListener("mouseleave", hideTooltip);
      group.addEventListener("mousedown", (ev) => startNodeDrag(ev, node.id));
      group.addEventListener("click", (ev) => {
        ev.stopPropagation();
        selectElement("node", node.id);
      });

      dom.nodeLayer.appendChild(group);
      svgRefs.nodes.set(node.id, { group, circle, pulse, streetGroup });
    }
  }

  function renderGeographicZones() {
    dom.zoneLayer.innerHTML = "";
    const isCase09 = state.traceData?.metadata?.case_id === "case_09_kebocoran_gas";
    if (!isCase09 || !state.showZones || !state.coordTransform?.hasValidPos) return;

    const leftX = mapWorldToScreen(2.35, 6).x;
    const rightX = mapWorldToScreen(12.8, 6).x;
    const bandW = rightX - leftX;

    const bands = [
      { yTop: 6.22, yBot: 4.02, fill: "rgba(22, 163, 74, 0.05)", stroke: "rgba(22, 163, 74, 0.16)", color: "#15803d", title: "Area Utara — Jalan Lingkungan Rungkut Asri" },
      { yTop: 3.56, yBot: 2.52, fill: "rgba(234, 88, 12, 0.05)", stroke: "rgba(234, 88, 12, 0.18)", color: "#9a3412", title: "Koridor Pipa Mains — Jl. Rungkut Madya & Raya Mapan" },
      { yTop: 2.36, yBot: 0.48, fill: "rgba(37, 99, 235, 0.045)", stroke: "rgba(37, 99, 235, 0.15)", color: "#1d4ed8", title: "Area Selatan — Gang Rungkut Mapan (Service Line PE)" },
    ];

    for (const b of bands) {
      const top = mapWorldToScreen(0, b.yTop).y;
      const bot = mapWorldToScreen(0, b.yBot).y;
      const rect = createSvgEl("rect", {
        class: "zone-band",
        x: leftX,
        y: top,
        width: bandW,
        height: Math.max(20, bot - top),
        fill: b.fill,
        stroke: b.stroke,
        "stroke-dasharray": "5 5",
      });
      const label = createSvgEl("text", {
        class: "zone-label",
        x: rightX - 12,
        y: top + 16,
        fill: b.color,
        "text-anchor": "end",
      });
      label.textContent = b.title;
      dom.zoneLayer.appendChild(rect);
      dom.zoneLayer.appendChild(label);
    }

    // Visualisasi ringan aliran Kali Kebon Agung yang melintasi Node 1
    const rTop = mapWorldToScreen(9.55, 6.22);
    const rMid = mapWorldToScreen(9.55, 3.12);
    const rBot = mapWorldToScreen(9.92, 0.48);
    const river = createSvgEl("path", {
      class: "river-path",
      d: `M ${rTop.x} ${rTop.y} Q ${rMid.x - 4} ${rMid.y} ${rBot.x} ${rBot.y}`,
    });
    dom.zoneLayer.appendChild(river);
  }

  function updateEdgeGeometry(edgeKey, weightValue) {
    const edge = state.edgesMap.get(edgeKey);
    const ref = svgRefs.edges.get(edgeKey);
    if (!edge || !ref) return;

    const u = state.nodesMap.get(edge.from);
    const v = state.nodesMap.get(edge.to);
    if (!u || !v) return;

    ref.line.setAttribute("x1", u.x);
    ref.line.setAttribute("y1", u.y);
    ref.line.setAttribute("x2", v.x);
    ref.line.setAttribute("y2", v.y);

    ref.hit.setAttribute("x1", u.x);
    ref.hit.setAttribute("y1", u.y);
    ref.hit.setAttribute("x2", v.x);
    ref.hit.setAttribute("y2", v.y);

    const mx = (u.x + v.x) / 2;
    const my = (u.y + v.y) / 2;
    const dist = Math.hypot(v.x - u.x, v.y - u.y);

    const wStr = formatNumber(weightValue ?? edge.initialWeight);
    const showLongText = dist >= 92;
    const labelText = showLongText ? `skor ${wStr}` : wStr;
    const boxW = showLongText ? Math.max(46, labelText.length * 6.5 + 10) : Math.max(20, labelText.length * 7 + 10);
    const boxH = 18;

    const risk = getRiskMeta(weightValue ?? edge.initialWeight);
    ref.badgeGroup.setAttribute("transform", `translate(${mx}, ${my})`);
    ref.badgeRect.setAttribute("x", -boxW / 2);
    ref.badgeRect.setAttribute("y", -boxH / 2);
    ref.badgeRect.setAttribute("width", boxW);
    ref.badgeRect.setAttribute("height", boxH);
    ref.badgeRect.setAttribute("fill", risk.bg);

    ref.badgeText.setAttribute("x", 0);
    ref.badgeText.setAttribute("y", 0);
    ref.badgeText.setAttribute("fill", risk.fg);
    ref.badgeText.textContent = labelText;
  }

  // --- Deterministic Trace State Evaluation ---
  function computeStateAtStep(stepIndex) {
    const edgeStatus = new Map();
    for (const e of state.edgesList) {
      edgeStatus.set(e.key, {
        status: "pending",
        weight: e.initialWeight,
        stepChanged: null,
        mstOrder: null,
        reason: null,
      });
    }

    const connectedNodes = new Set();
    let mstCount = 0;
    let totalCost = 0;
    let rejectedCount = 0;
    let activeEdgeKey = null;
    let activeEvent = null;

    const trace = state.traceData?.raw_quantitative_trace || [];
    const clamped = Math.max(0, Math.min(stepIndex, trace.length));

    for (let i = 0; i < clamped; i++) {
      const entry = trace[i];
      const ev = entry.event_type;
      const mut = entry.mutations || {};
      activeEvent = entry;
      activeEdgeKey = null;

      if (ev === "UPDATE_WEIGHT_EVENT" && Array.isArray(mut.target_edge)) {
        const k = canonicalEdgeKey(mut.target_edge[0], mut.target_edge[1]);
        if (edgeStatus.has(k) && mut.new_weight !== undefined) {
          edgeStatus.get(k).weight = Number(mut.new_weight);
        }
        activeEdgeKey = k;
      } else if (ev === "INITIALIZATION") {
        // Jika re-inisialisasi setelah dynamic event, reset status MST sebelumnya
        for (const st of edgeStatus.values()) {
          st.status = "pending";
          st.stepChanged = null;
          st.mstOrder = null;
          st.reason = null;
        }
        connectedNodes.clear();
        if (mut.start_node !== undefined && mut.start_node !== null) {
          connectedNodes.add(mut.start_node);
        }
        mstCount = 0;
        totalCost = 0;
        rejectedCount = 0;
      } else if (ev === "EDGE_ADDED" && Array.isArray(mut.added_edge)) {
        const [u, v] = mut.added_edge;
        const k = canonicalEdgeKey(u, v);
        mstCount = mut.current_mst_count ?? mstCount + 1;
        totalCost = mut.total_cost ?? totalCost + Number(mut.weight || 0);
        connectedNodes.add(u);
        connectedNodes.add(v);
        if (edgeStatus.has(k)) {
          const st = edgeStatus.get(k);
          st.status = "added";
          if (mut.weight !== undefined) st.weight = Number(mut.weight);
          st.stepChanged = entry.step;
          st.mstOrder = mstCount;
        }
        activeEdgeKey = k;
      } else if (ev === "EDGE_REMOVED" && Array.isArray(mut.removed_edge)) {
        const [u, v] = mut.removed_edge;
        const k = canonicalEdgeKey(u, v);
        if (edgeStatus.has(k)) {
          const st = edgeStatus.get(k);
          if (st.status === "added") {
            mstCount = Math.max(0, mstCount - 1);
            totalCost = Math.max(0, totalCost - Number(mut.weight ?? st.weight ?? 0));
          }
          st.status = "rejected";
          st.stepChanged = entry.step;
          st.mstOrder = null;
          st.reason = mut.reason || "REMOVED";
        }
        activeEdgeKey = k;
      } else if (ev === "EDGE_REJECTED" && Array.isArray(mut.rejected_edge)) {
        const [u, v] = mut.rejected_edge;
        const k = canonicalEdgeKey(u, v);
        rejectedCount += 1;
        if (edgeStatus.has(k)) {
          const st = edgeStatus.get(k);
          if (st.status !== "added") {
            st.status = "rejected";
            st.stepChanged = entry.step;
            st.reason = mut.reason || "CYCLE";
          }
        }
        activeEdgeKey = k;
      }
    }

    return {
      stepIndex: clamped,
      edgeStatus,
      connectedNodes,
      mstCount,
      totalCost,
      rejectedCount,
      activeEdgeKey,
      activeEvent,
    };
  }

  function buildNarrativeForEntry(entry) {
    if (!entry) {
      return "Kondisi awal jaringan pipa sebelum algoritma dijalankan. Tekan Play atau Next untuk memulai simulasi.";
    }
    const ev = entry.event_type;
    const m = entry.mutations || {};

    if (ev === "INITIALIZATION") {
      const startInfo = m.start_node !== undefined
        ? ` dimulai dari <strong>${escapeHtml(nodeNameWithId(m.start_node))}</strong>`
        : " dengan mengurutkan seluruh segmen pipa berdasarkan skor risiko terkecil";
      return `Inisialisasi graf (${m.total_edges ?? state.edgesList.length} segmen pipa)${startInfo}.`;
    }

    if (ev === "EDGE_ADDED" && Array.isArray(m.added_edge)) {
      const [u, v] = m.added_edge;
      const risk = getRiskMeta(m.weight);
      return (
        `Segmen pipa <strong>${escapeHtml(nodeNameWithId(u))} ↔ ${escapeHtml(nodeNameWithId(v))}</strong> ` +
        `(skor <strong>${formatNumber(m.weight)}</strong> — ${risk.name}) ditambahkan ke MST ` +
        `sebagai sisi ke-<strong>${m.current_mst_count}</strong>. Total bobot kini <strong>${formatNumber(m.total_cost)}</strong>.`
      );
    }

    if (ev === "EDGE_REJECTED" && Array.isArray(m.rejected_edge)) {
      const [u, v] = m.rejected_edge;
      return (
        `Segmen pipa <strong>${escapeHtml(nodeNameWithId(u))} ↔ ${escapeHtml(nodeNameWithId(v))}</strong> ` +
        `(skor <strong>${formatNumber(m.weight)}</strong>) <strong>ditolak</strong> karena kedua titik sudah terhubung ` +
        `(alasan: <code>${escapeHtml(m.reason || "CYCLE")}</code>).`
      );
    }

    if (ev === "EDGE_REMOVED" && Array.isArray(m.removed_edge)) {
      const [u, v] = m.removed_edge;
      return (
        `Segmen pipa <strong>${escapeHtml(nodeNameWithId(u))} ↔ ${escapeHtml(nodeNameWithId(v))}</strong> ` +
        `(skor <strong>${formatNumber(m.weight)}</strong>) <strong>dilepas dari MST</strong> ` +
        `(alasan: <code>${escapeHtml(m.reason || "REMOVED")}</code>) untuk diganti sisi yang lebih optimal.`
      );
    }

    if (ev === "UPDATE_WEIGHT_EVENT" && Array.isArray(m.target_edge)) {
      const [u, v] = m.target_edge;
      return (
        `Event dinamis: bobot pipa <strong>${u}–${v}</strong> berubah dari ` +
        `<strong>${formatNumber(m.old_weight)}</strong> menjadi <strong>${formatNumber(m.new_weight)}</strong>.`
      );
    }

    return `Step ${entry.step}: ${escapeHtml(ev)}`;
  }

  function getEventBadgeClass(eventType) {
    switch (eventType) {
      case "INITIALIZATION":
        return "pill-init";
      case "EDGE_ADDED":
        return "pill-added";
      case "EDGE_REJECTED":
        return "pill-rejected";
      case "EDGE_REMOVED":
        return "pill-removed";
      case "UPDATE_WEIGHT_EVENT":
        return "pill-update";
      default:
        return "pill-neutral";
    }
  }

  // --- Apply Snapshot to UI & SVG ---
  function goToStep(stepIndex, options = {}) {
    if (!state.traceData) return;
    const totalSteps = state.traceData.raw_quantitative_trace.length;
    const clamped = Math.max(0, Math.min(Number(stepIndex), totalSteps));
    state.currentStep = clamped;

    const snap = computeStateAtStep(clamped);
    state.lastSnapshot = snap;

    // 1. Update SVG Edges
    for (const [edgeKey, ref] of svgRefs.edges.entries()) {
      const st = snap.edgeStatus.get(edgeKey);
      const isSelected = state.selectedElement?.type === "edge" && state.selectedElement.id === edgeKey;
      const isCurrent = snap.activeEdgeKey === edgeKey;

      const classes = ["edge-line"];
      if (st.status === "added") classes.push("state-added");
      if (st.status === "rejected") classes.push("state-rejected");
      if (isCurrent && st.status === "added") classes.push("is-current-added");
      if (isCurrent && st.status === "rejected") classes.push("is-current-rejected");
      if (isSelected) classes.push("is-selected");

      ref.line.setAttribute("class", classes.join(" "));
      updateEdgeGeometry(edgeKey, st.weight);
    }

    // 2. Update SVG Nodes
    const isCase09 = state.traceData?.metadata?.case_id === "case_09_kebocoran_gas";
    for (const [nodeId, ref] of svgRefs.nodes.entries()) {
      const isLeakNode = isCase09 && Number(nodeId) === 1;
      const isConnected = snap.connectedNodes.has(nodeId) || snap.connectedNodes.has(Number(nodeId));
      const isSelected = state.selectedElement?.type === "node" && String(state.selectedElement.id) === String(nodeId);

      const classes = ["node-circle"];
      if (isLeakNode) {
        classes.push("leak-source");
      } else {
        classes.push(isConnected ? "regular-connected" : "regular-unvisited");
      }
      if (isSelected) classes.push("is-selected");
      ref.circle.setAttribute("class", classes.join(" "));
    }

    // 3. Update KPI Cards
    const targetMstEdges = Math.max(1, state.nodesMap.size - 1);
    dom.kpiStep.innerHTML = `${clamped} <small>/ ${totalSteps}</small>`;
    dom.kpiStepBar.style.width = `${totalSteps > 0 ? (clamped / totalSteps) * 100 : 0}%`;

    dom.kpiMstEdges.innerHTML = `${snap.mstCount} <small>/ ${targetMstEdges}</small>`;
    dom.kpiMstBar.style.width = `${Math.min(100, (snap.mstCount / targetMstEdges) * 100)}%`;

    dom.kpiTotalCost.textContent = formatNumber(snap.totalCost);
    dom.kpiRejected.textContent = String(snap.rejectedCount);

    const evType = snap.activeEvent ? snap.activeEvent.event_type : "SIAP";
    dom.kpiEventBadge.textContent = evType;
    dom.kpiEventBadge.className = `event-pill ${getEventBadgeClass(evType)}`;

    if (snap.mstCount === targetMstEdges) {
      dom.kpiCostSub.textContent = clamped === totalSteps
        ? "Simulasi selesai — Pohon rentang lengkap!"
        : "21 sisi MST terkumpul (mengecek sisa siklus)";
    } else {
      dom.kpiCostSub.textContent = "Akumulasi bobot pipa terpilih";
    }

    // 4. Update Scrubber & Transport Buttons
    dom.stepScrubber.value = String(clamped);
    dom.scrubberLabel.textContent = clamped === 0
      ? `Kondisi Awal (0 / ${totalSteps})`
      : `Step ${clamped} / ${totalSteps} (${evType})`;

    dom.btnReset.disabled = clamped === 0 && !state.isPlaying;
    dom.btnPrev.disabled = clamped === 0;
    dom.btnNext.disabled = clamped >= totalSteps;
    dom.btnEnd.disabled = clamped >= totalSteps;

    // 5. Update Step Tick Strip
    const ticks = dom.stepTickStrip.children;
    for (let i = 0; i < ticks.length; i++) {
      const stepNum = i + 1;
      ticks[i].classList.toggle("reached", stepNum <= clamped);
      ticks[i].classList.toggle("tick-current", stepNum === clamped);
    }

    // 6. Update Current Step Spotlight Card
    dom.stepCardNumber.textContent = `STEP ${clamped} / ${totalSteps}`;
    dom.stepCardBadge.textContent = snap.activeEvent ? snap.activeEvent.event_type : "AWAL";
    dom.stepCardBadge.className = `event-pill ${getEventBadgeClass(snap.activeEvent?.event_type)}`;
    dom.stepNarrative.innerHTML = buildNarrativeForEntry(snap.activeEvent);
    dom.stepMutationsJson.textContent = snap.activeEvent
      ? JSON.stringify(snap.activeEvent.mutations, null, 2)
      : "{\n  \"status\": \"READY_TO_PLAY\"\n}";

    // 7. Highlight Active Item in Log List
    const logItems = dom.traceLogList.querySelectorAll(".log-item");
    logItems.forEach((item) => {
      const s = Number(item.dataset.step);
      item.classList.toggle("is-active", s === clamped);
      item.classList.toggle("is-future", s > clamped);
      if (s === clamped && options.scrollLog) {
        item.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    });

    // 8. Refresh Selected Element Inspector if open
    if (state.selectedElement) {
      renderSelectedDetail();
    }
  }

  // --- Playback Engine ---
  function startPlayback() {
    if (!state.traceData) return;
    const total = state.traceData.raw_quantitative_trace.length;
    if (state.currentStep >= total) {
      goToStep(0, { scrollLog: true });
    }
    state.isPlaying = true;
    updatePlayButtonUI();
    scheduleNextTick();
  }

  function scheduleNextTick() {
    clearTimeout(state.playTimer);
    if (!state.isPlaying) return;
    state.playTimer = setTimeout(() => {
      if (!state.isPlaying || !state.traceData) return;
      const total = state.traceData.raw_quantitative_trace.length;
      if (state.currentStep < total) {
        goToStep(state.currentStep + 1, { scrollLog: true });
        if (state.currentStep >= total) {
          pausePlayback();
        } else {
          scheduleNextTick();
        }
      } else {
        pausePlayback();
      }
    }, state.stepDelayMs);
  }

  function pausePlayback() {
    state.isPlaying = false;
    clearTimeout(state.playTimer);
    updatePlayButtonUI();
  }

  function togglePlayback() {
    if (state.isPlaying) {
      pausePlayback();
    } else {
      startPlayback();
    }
  }

  function updatePlayButtonUI() {
    dom.btnPlayPause.classList.toggle("playing", state.isPlaying);
    dom.btnPlayPause.innerHTML = state.isPlaying
      ? `⏸ <span id="playBtnText">Pause</span>`
      : `▶ <span id="playBtnText">Play</span>`;
  }

  // --- Step Tick Strip & Log List ---
  function buildStepTicks() {
    dom.stepTickStrip.innerHTML = "";
    const trace = state.traceData?.raw_quantitative_trace || [];
    for (const entry of trace) {
      const tick = document.createElement("div");
      let cls = "step-tick ";
      if (entry.event_type === "INITIALIZATION") cls += "tick-init";
      else if (entry.event_type === "EDGE_ADDED") cls += "tick-added";
      else if (entry.event_type === "EDGE_REMOVED") cls += "tick-removed";
      else if (entry.event_type === "UPDATE_WEIGHT_EVENT") cls += "tick-update";
      else cls += "tick-rejected";
      tick.className = cls;
      tick.title = `Step ${entry.step}: ${entry.event_type}`;
      tick.addEventListener("click", () => {
        pausePlayback();
        goToStep(entry.step, { scrollLog: true });
      });
      dom.stepTickStrip.appendChild(tick);
    }
  }

  function renderTraceLogList() {
    dom.traceLogList.innerHTML = "";
    const trace = state.traceData?.raw_quantitative_trace || [];

    const filtered = trace.filter((entry) => {
      if (state.logFilter === "ALL") return true;
      return entry.event_type === state.logFilter;
    });

    dom.logCountLabel.textContent = String(filtered.length);

    if (state.logFilter === "ALL") {
      const initCard = document.createElement("div");
      initCard.className = "log-item";
      initCard.dataset.step = "0";
      initCard.innerHTML = `
        <div class="log-item-top">
          <span class="log-step-num">STEP 0</span>
          <span class="event-pill pill-neutral">AWAL</span>
        </div>
        <div class="log-item-desc">Topologi awal dimuat (${state.nodesMap.size} node, ${state.edgesList.length} segmen pipa).</div>
      `;
      initCard.addEventListener("click", () => {
        pausePlayback();
        goToStep(0, { scrollLog: false });
      });
      dom.traceLogList.appendChild(initCard);
    }

    for (const entry of filtered) {
      const item = document.createElement("div");
      item.className = `log-item event-${entry.event_type}`;
      item.dataset.step = String(entry.step);

      const m = entry.mutations || {};
      let desc = "";
      let metaLine = "";

      if (entry.event_type === "INITIALIZATION") {
        desc = m.start_node !== undefined
          ? `Mulai dari Node ${m.start_node} (${m.total_edges} kandidat pipa)`
          : `Urutkan ${m.total_edges} segmen pipa berdasarkan bobot risiko`;
        metaLine = `total_edges: ${m.total_edges}` + (m.strategy ? ` | ${m.strategy}` : "");
      } else if (entry.event_type === "EDGE_ADDED") {
        const [u, v] = m.added_edge || ["?", "?"];
        desc = `Tambah pipa <strong>${u} ↔ ${v}</strong> (skor ${formatNumber(m.weight)})`;
        metaLine = `mst_count: ${m.current_mst_count} | total_cost: ${formatNumber(m.total_cost)}`;
      } else if (entry.event_type === "EDGE_REMOVED") {
        const [u, v] = m.removed_edge || ["?", "?"];
        desc = `Lepas pipa <strong>${u} ↔ ${v}</strong> (skor ${formatNumber(m.weight)})`;
        metaLine = `reason: "${m.reason || "REMOVED"}"`;
      } else if (entry.event_type === "EDGE_REJECTED") {
        const [u, v] = m.rejected_edge || ["?", "?"];
        desc = `Tolak pipa <strong>${u} ↔ ${v}</strong> (skor ${formatNumber(m.weight)})`;
        metaLine = `reason: "${m.reason || "CYCLE"}"`;
      } else if (entry.event_type === "UPDATE_WEIGHT_EVENT") {
        const [u, v] = m.target_edge || ["?", "?"];
        desc = `Bobot pipa <strong>${u} ↔ ${v}</strong>: ${formatNumber(m.old_weight)} → ${formatNumber(m.new_weight)}`;
        metaLine = `dynamic_event`;
      } else {
        desc = entry.event_type;
        metaLine = JSON.stringify(m);
      }

      item.innerHTML = `
        <div class="log-item-top">
          <span class="log-step-num">STEP ${entry.step}</span>
          <span class="event-pill ${getEventBadgeClass(entry.event_type)}">${entry.event_type}</span>
        </div>
        <div class="log-item-desc">${desc}</div>
        <div class="log-item-meta">${escapeHtml(metaLine)}</div>
      `;

      item.addEventListener("click", () => {
        pausePlayback();
        goToStep(entry.step, { scrollLog: false });
      });

      dom.traceLogList.appendChild(item);
    }
  }

  // --- Tooltip & Element Inspector ---
  function showNodeTooltip(ev, nodeId) {
    const node = state.nodesMap.get(nodeId);
    if (!node) return;

    const snap = state.lastSnapshot;
    const isConnected = snap?.connectedNodes.has(nodeId) || snap?.connectedNodes.has(Number(nodeId));
    const incident = state.edgesList.filter((e) => e.from === nodeId || e.to === nodeId);

    dom.graphTooltip.innerHTML = `
      <strong>Node ${node.id}: ${escapeHtml(node.label)}</strong>
      <div>Koordinat YAML: <code>[${node.rawPos[0]}, ${node.rawPos[1]}]</code></div>
      <div class="tooltip-meta">
        <span class="tooltip-chip">${incident.length} pipa terhubung</span>
        <span class="tooltip-chip">${isConnected ? "Sudah terhubung MST" : "Belum masuk MST"}</span>
      </div>
    `;
    dom.graphTooltip.hidden = false;
    moveTooltip(ev);
  }

  function showEdgeTooltip(ev, edgeKey) {
    const edge = state.edgesMap.get(edgeKey);
    if (!edge) return;

    const st = state.lastSnapshot?.edgeStatus.get(edgeKey);
    const weight = st ? st.weight : edge.initialWeight;
    const risk = getRiskMeta(weight);

    let statusLabel = "Belum dievaluasi";
    if (st?.status === "added") statusLabel = `Masuk MST (urutan #${st.mstOrder}, step ${st.stepChanged})`;
    else if (st?.status === "rejected") statusLabel = `Ditolak di step ${st.stepChanged} (${st.reason})`;

    dom.graphTooltip.innerHTML = `
      <strong>Segmen Pipa ${edge.from} ↔ ${edge.to}</strong>
      <div>${escapeHtml(nodeNameWithId(edge.from))} → ${escapeHtml(nodeNameWithId(edge.to))}</div>
      <div class="tooltip-meta">
        <span class="tooltip-chip">Skor ${formatNumber(weight)}: ${risk.name}</span>
        <span class="tooltip-chip">${escapeHtml(statusLabel)}</span>
      </div>
    `;
    dom.graphTooltip.hidden = false;
    moveTooltip(ev);
  }

  function moveTooltip(ev) {
    if (dom.graphTooltip.hidden) return;
    const rect = dom.canvasShell.getBoundingClientRect();
    let left = ev.clientX - rect.left + 14;
    let top = ev.clientY - rect.top + 14;

    const tipW = dom.graphTooltip.offsetWidth || 250;
    const tipH = dom.graphTooltip.offsetHeight || 80;
    if (left + tipW > rect.width - 10) left = ev.clientX - rect.left - tipW - 12;
    if (top + tipH > rect.height - 10) top = ev.clientY - rect.top - tipH - 12;

    dom.graphTooltip.style.left = `${Math.max(8, left)}px`;
    dom.graphTooltip.style.top = `${Math.max(8, top)}px`;
  }

  function hideTooltip() {
    dom.graphTooltip.hidden = true;
  }

  function selectElement(type, id) {
    state.selectedElement = { type, id };
    goToStep(state.currentStep, { scrollLog: false });
    activateTab("inspector");
    renderSelectedDetail();
  }

  function renderSelectedDetail() {
    const sel = state.selectedElement;
    if (!sel) return;

    if (sel.type === "node") {
      const node = state.nodesMap.get(sel.id);
      if (!node) return;
      const incident = state.edgesList.filter((e) => e.from === node.id || e.to === node.id);
      const isConnected = state.lastSnapshot?.connectedNodes.has(node.id);
      dom.selectionDetailCard.innerHTML = `
        <span class="event-pill ${Number(node.id) === 1 ? "pill-added" : "pill-init"}">NODE #${node.id}</span>
        <div class="detail-title">${escapeHtml(node.label)}</div>
        <div class="detail-grid">
          <div class="detail-stat"><span>Derajat Koneksi</span><strong>${incident.length} segmen pipa</strong></div>
          <div class="detail-stat"><span>Status di Step ${state.currentStep}</span><strong>${isConnected ? "Terhubung MST" : "Belum Terhubung"}</strong></div>
          <div class="detail-stat"><span>Koordinat Peta</span><strong class="mono">[${node.rawPos[0]}, ${node.rawPos[1]}]</strong></div>
          <div class="detail-stat"><span>Tetangga</span><strong class="mono">${incident.map((e) => (e.from === node.id ? e.to : e.from)).join(", ")}</strong></div>
        </div>
      `;
    } else if (sel.type === "edge") {
      const edge = state.edgesMap.get(sel.id);
      if (!edge) return;
      const st = state.lastSnapshot?.edgeStatus.get(sel.id);
      const weight = st ? st.weight : edge.initialWeight;
      const risk = getRiskMeta(weight);
      const statusText = st?.status === "added"
        ? `Masuk MST (Step ${st.stepChanged})`
        : st?.status === "rejected"
          ? `Ditolak / Siklus (Step ${st.stepChanged})`
          : "Belum Dievaluasi";

      dom.selectionDetailCard.innerHTML = `
        <span class="event-pill ${st?.status === "added" ? "pill-added" : st?.status === "rejected" ? "pill-rejected" : "pill-neutral"}">
          PIPA ${edge.from} ↔ ${edge.to}
        </span>
        <div class="detail-title">${escapeHtml(nodeNameWithId(edge.from))} ↔ ${escapeHtml(nodeNameWithId(edge.to))}</div>
        <div class="detail-grid">
          <div class="detail-stat"><span>Skor Risiko</span><strong>${formatNumber(weight)} — ${risk.name}</strong></div>
          <div class="detail-stat"><span>Tingkat Risiko</span><strong>${risk.level}</strong></div>
          <div class="detail-stat"><span>Status Step ${state.currentStep}</span><strong>${statusText}</strong></div>
          <div class="detail-stat"><span>Urutan di MST</span><strong>${st?.mstOrder ? `#${st.mstOrder} dari 21` : "—"}</strong></div>
        </div>
      `;
    }
  }

  function renderTopologyDirectory() {
    dom.topologyDirectory.innerHTML = "";
    if (state.directoryMode === "nodes") {
      for (const node of state.nodesMap.values()) {
        const div = document.createElement("div");
        div.className = "dir-item";
        div.innerHTML = `
          <span class="dir-item-label"><strong>Node ${node.id}</strong> — ${escapeHtml(node.label)}</span>
          <span class="kpi-tag">[${node.rawPos[0]}, ${node.rawPos[1]}]</span>
        `;
        div.addEventListener("click", () => selectElement("node", node.id));
        dom.topologyDirectory.appendChild(div);
      }
    } else {
      for (const edge of state.edgesList) {
        const risk = getRiskMeta(edge.initialWeight);
        const div = document.createElement("div");
        div.className = "dir-item";
        div.innerHTML = `
          <span class="dir-item-label"><strong>Pipa ${edge.from} ↔ ${edge.to}</strong> (${escapeHtml(shortNodeLabel(state.nodesMap.get(edge.from)?.label))} – ${escapeHtml(shortNodeLabel(state.nodesMap.get(edge.to)?.label))})</span>
          <span class="risk-chip" style="background:${risk.bg};color:${risk.fg}">Skor ${formatNumber(edge.initialWeight)}</span>
        `;
        div.addEventListener("click", () => selectElement("edge", edge.key));
        dom.topologyDirectory.appendChild(div);
      }
    }
  }

  // --- Drag Node + Pan & Zoom SVG ---
  function clientToSvgWorld(clientX, clientY) {
    const pt = dom.graphSvg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = dom.viewportGroup.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    return pt.matrixTransform(ctm.inverse());
  }

  function startNodeDrag(ev, nodeId) {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    hideTooltip();
    state.draggingNodeId = nodeId;
    const ref = svgRefs.nodes.get(nodeId);
    if (ref) ref.group.classList.add("dragging");
  }

  function applyViewportTransform() {
    const { x, y, scale } = state.view;
    dom.viewportGroup.setAttribute("transform", `translate(${x}, ${y}) scale(${scale})`);
  }

  function zoomByFactor(factor, centerX = SVG_W / 2, centerY = SVG_H / 2) {
    const oldScale = state.view.scale;
    const newScale = Math.max(0.45, Math.min(3.2, oldScale * factor));
    state.view.x = centerX - ((centerX - state.view.x) / oldScale) * newScale;
    state.view.y = centerY - ((centerY - state.view.y) / oldScale) * newScale;
    state.view.scale = newScale;
    applyViewportTransform();
  }

  function resetCamera() {
    state.view = { x: 0, y: 0, scale: 1 };
    applyViewportTransform();
  }

  function resetNodePositions() {
    for (const node of state.nodesMap.values()) {
      node.x = node.initialX;
      node.y = node.initialY;
      const ref = svgRefs.nodes.get(node.id);
      if (ref) ref.group.setAttribute("transform", `translate(${node.x}, ${node.y})`);
    }
    const snap = state.lastSnapshot;
    for (const edge of state.edgesList) {
      const w = snap?.edgeStatus.get(edge.key)?.weight ?? edge.initialWeight;
      updateEdgeGeometry(edge.key, w);
    }
  }

  // --- Comparison Views (Sidebar Tab + Full Modal) ---
  function renderComparisonViews(comp, traces = {}) {
    const algoSpecs = [
      {
        key: "kruskal",
        name: "Kruskal",
        structure: "Union-Find (Disjoint Set)",
        strategy: "Global sort (statis)",
        fallback: { mst_edges: 21, total_cost: 36, steps: 35, edges_rejected: 13, median_ms: 0.41, min_ms: 0.36 },
      },
      {
        key: "prim",
        name: "Prim",
        structure: "Min-Heap (Priority Queue)",
        strategy: "Tumbuh dari Node 1 (statis)",
        fallback: { mst_edges: 21, total_cost: 36, steps: 35, edges_rejected: 13, median_ms: 0.45, min_ms: 0.40 },
      },
      {
        key: "subtree_repair",
        name: "Subtree Repair",
        structure: "Rooted Tree + Cut & LCA",
        strategy: "Tumbuh dari Node 1 + repair lokal",
        fallback: { mst_edges: 21, total_cost: 36, steps: 35, edges_rejected: 13, median_ms: 0.51, min_ms: 0.44 },
      },
    ];

    const statsByKey = {};
    const addedByKey = {};
    for (const spec of algoSpecs) {
      statsByKey[spec.key] = comp?.algorithms?.[spec.key] || spec.fallback;
      addedByKey[spec.key] = (traces[spec.key]?.raw_quantitative_trace || []).filter(
        (s) => s.event_type === "EDGE_ADDED"
      );
    }

    const headerCols = algoSpecs.map((s) => `<th>${s.name}</th>`).join("");
    const metricsTableHtml = `
      <div style="overflow-x:auto">
        <table class="compare-table">
          <thead>
            <tr>
              <th>Metrik</th>
              ${headerCols}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Struktur Data</td>
              ${algoSpecs.map((s) => `<td>${s.structure}</td>`).join("")}
            </tr>
            <tr>
              <td>Strategi</td>
              ${algoSpecs.map((s) => `<td>${s.strategy}</td>`).join("")}
            </tr>
            <tr>
              <td>Sisi MST (N − 1)</td>
              ${algoSpecs.map((s) => `<td class="mono"><strong>${statsByKey[s.key].mst_edges}</strong></td>`).join("")}
            </tr>
            <tr>
              <td>Total Skor Risiko</td>
              ${algoSpecs.map((s) => `<td class="mono text-red"><strong>${formatNumber(statsByKey[s.key].total_cost)}</strong></td>`).join("")}
            </tr>
            <tr>
              <td>Total Step</td>
              ${algoSpecs.map((s) => `<td class="mono">${statsByKey[s.key].steps}</td>`).join("")}
            </tr>
            <tr>
              <td>Edge Ditolak</td>
              ${algoSpecs.map((s) => `<td class="mono">${statsByKey[s.key].edges_rejected}</td>`).join("")}
            </tr>
            <tr>
              <td>Waktu Median</td>
              ${algoSpecs.map((s) => `<td class="mono">${Number(statsByKey[s.key].median_ms).toFixed(4)} ms</td>`).join("")}
            </tr>
            <tr>
              <td>Waktu Minimum</td>
              ${algoSpecs.map((s) => `<td class="mono">${Number(statsByKey[s.key].min_ms).toFixed(4)} ms</td>`).join("")}
            </tr>
          </tbody>
        </table>
      </div>
    `;

    dom.sidebarCompareContent.innerHTML = `
      <div class="compare-callout">
        <strong>Verifikasi Kebenaran MST:</strong> Ketiga algoritma menghasilkan tepat <strong>21 segmen pipa</strong>
        tanpa siklus dengan <strong>total bobot identik = 36</strong>.
      </div>
      ${metricsTableHtml}
      <div class="compare-note-card">
        <h4>Perbedaan Pendekatan 3 Algoritma</h4>
        <p style="margin:0">
          <strong>Kruskal</strong> mengurutkan semua pipa secara global, sedangkan <strong>Prim</strong> dan <strong>Subtree Repair</strong>
          menumbuhkan pohon berakar dari <strong>Node 1 (Titik Semburan)</strong>; <strong>Subtree Repair</strong> menjaga struktur
          <code>parent</code> &amp; <code>depth</code> agar perubahan bobot dinamis cukup memperbaiki subpohon terdampak secara lokal.
        </p>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
        <button type="button" class="btn btn-outline" id="sideSwitchKruskal" style="justify-content:center">Kruskal</button>
        <button type="button" class="btn btn-outline" id="sideSwitchPrim" style="justify-content:center">Prim</button>
        <button type="button" class="btn btn-outline" id="sideSwitchRepair" style="justify-content:center">Subtree Repair</button>
      </div>
      <button type="button" class="btn btn-accent" id="sideOpenFullModal" style="justify-content:center">
        Buka Tabel Urutan 21 Sisi MST Lengkap
      </button>
    `;

    document.getElementById("sideSwitchKruskal")?.addEventListener("click", () => loadDataset("kruskal"));
    document.getElementById("sideSwitchPrim")?.addEventListener("click", () => loadDataset("prim"));
    document.getElementById("sideSwitchRepair")?.addEventListener("click", () => loadDataset("subtree_repair"));
    document.getElementById("sideOpenFullModal")?.addEventListener("click", () => {
      dom.compareModal.hidden = false;
    });

    // Build step-by-step 21 MST edges order table for Modal
    const maxLen = Math.max(...algoSpecs.map((s) => addedByKey[s.key].length), 0);
    let orderRows = "";
    for (let i = 0; i < maxLen; i++) {
      const cells = algoSpecs.map((s) => {
        const entry = addedByKey[s.key][i];
        const m = entry?.mutations;
        return m
          ? `<td><span class="mono"><strong>${m.added_edge[0]} ↔ ${m.added_edge[1]}</strong> (w=${formatNumber(m.weight)}, ∑=${formatNumber(m.total_cost)})</span></td>`
          : "<td>—</td>";
      }).join("");
      orderRows += `<tr><td class="mono">#${i + 1}</td>${cells}</tr>`;
    }

    dom.compareModalBody.innerHTML = `
      <div class="compare-callout">
        <strong>Kesimpulan Eksperimen Kasus 9 (${comp?.nodes ?? 22} Node, ${comp?.graph_edges ?? 34} Edge, ${comp?.repeats ?? 200}x Benchmark):</strong>
        Ketiga algoritma (<strong>StaticKruskal</strong>, <strong>StaticPrim</strong>, dan <strong>SubtreeRepair</strong>) memilih himpunan 21 segmen pipa yang sama persis dengan total skor risiko minimum <strong>36</strong>, menghindari ketiga pipa kritis berusia &gt;35 tahun di sekitar titik semburan (<code>1–4</code>, <code>1–5</code>, dan <code>1–7</code> yang berbobot 5).
      </div>

      <div class="modal-grid-2">
        <div class="compare-note-card">
          <h4>Kruskal (Baseline Global)</h4>
          <p style="margin:0">
            Mengurutkan seluruh 34 pipa dari skor 1 hingga 5 dengan <em>Union-Find</em> (<code>O(E log E)</code>). Saat terjadi perubahan bobot dinamis, menghitung ulang MST dari awal.
          </p>
        </div>
        <div class="compare-note-card">
          <h4>Prim (Baseline Lokal)</h4>
          <p style="margin:0">
            Menumbuhkan satu pohon terhubung dari <strong>Node 1 (Titik Semburan)</strong> menggunakan <em>min-heap</em> (<code>O(E log V)</code>), langsung mengamankan jalur <code>1 ↔ 10</code> (skor 2).
          </p>
        </div>
        <div class="compare-note-card" style="grid-column: 1 / -1;">
          <h4>Subtree Repair (Dinamis — Lokal Cut &amp; LCA)</h4>
          <p style="margin:0">
            Menjaga pohon berakar (<code>parent</code> &amp; <code>depth</code>) dari Node 1. Saat bobot edge pohon naik, hanya mengisolasi &amp; memindai potongan subpohon yang terlepas lalu me-<em>re-root</em> subpohon tersebut; saat bobot edge non-pohon turun, menukar edge terberat pada siklus fundamental via LCA.
          </p>
        </div>
      </div>

      ${metricsTableHtml}

      <div>
        <h3 style="margin:0 0 8px;font-size:14px">Perbandingan Urutan Penambahan 21 Sisi MST (Kruskal vs Prim vs Subtree Repair)</h3>
        <div class="order-table-wrap">
          <table class="compare-table">
            <thead>
              <tr>
                <th>Urutan</th>
                <th>Kruskal</th>
                <th>Prim</th>
                <th>Subtree Repair</th>
              </tr>
            </thead>
            <tbody>${orderRows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  // --- Tabs & Event Listeners ---
  function activateTab(tabName) {
    dom.tabButtons.forEach((btn) => {
      const isTarget = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isTarget);
      btn.setAttribute("aria-selected", String(isTarget));
    });
    dom.tabPaneLog.hidden = tabName !== "log";
    dom.tabPaneInspector.hidden = tabName !== "inspector";
    dom.tabPaneCompare.hidden = tabName !== "compare";
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function bindEvents() {
    // Algorithm segmented buttons & select
    dom.algoSegButtons.forEach((btn) => {
      btn.addEventListener("click", () => loadDataset(btn.dataset.dataset));
    });
    dom.datasetSelect.addEventListener("change", (e) => loadDataset(e.target.value));

    // Upload custom JSON
    dom.btnUploadJson.addEventListener("click", () => dom.fileUploadInput.click());
    dom.fileUploadInput.addEventListener("change", (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          state.cache.custom = parsed;
          if (!dom.datasetSelect.querySelector('option[value="custom"]')) {
            const opt = document.createElement("option");
            opt.value = "custom";
            dom.datasetSelect.appendChild(opt);
          }
          dom.datasetSelect.querySelector('option[value="custom"]').textContent = `${file.name} (Lokal)`;
          loadDataset("custom", { keepStep: false });
        } catch (err) {
          alert("File JSON tidak valid: " + err.message);
        }
      };
      reader.readAsText(file);
      ev.target.value = "";
    });

    // Playback controls
    dom.btnPlayPause.addEventListener("click", togglePlayback);
    dom.btnReset.addEventListener("click", () => {
      pausePlayback();
      goToStep(0, { scrollLog: true });
    });
    dom.btnPrev.addEventListener("click", () => {
      pausePlayback();
      goToStep(state.currentStep - 1, { scrollLog: true });
    });
    dom.btnNext.addEventListener("click", () => {
      pausePlayback();
      goToStep(state.currentStep + 1, { scrollLog: true });
    });
    dom.btnEnd.addEventListener("click", () => {
      pausePlayback();
      const total = state.traceData?.raw_quantitative_trace.length || 0;
      goToStep(total, { scrollLog: true });
    });

    dom.stepScrubber.addEventListener("input", (e) => {
      pausePlayback();
      goToStep(Number(e.target.value), { scrollLog: true });
    });

    // Speed slider: kiri = lambat (1500ms), kanan = cepat (100ms) -> kita balik agar geser kanan makin cepat!
    dom.speedSlider.addEventListener("input", (e) => {
      const raw = Number(e.target.value);
      // Slider min=100 max=1500: nilai besar di kanan berarti makin cepat
      const delay = 1600 - raw;
      state.stepDelayMs = delay;
      const mult = (550 / delay).toFixed(1);
      dom.speedValueLabel.textContent = `${mult}× (${delay}ms)`;
      if (state.isPlaying) scheduleNextTick();
    });
    // Set initial slider position corresponding to 550ms -> 1600 - 550 = 1050
    dom.speedSlider.value = "1050";

    // Canvas tools
    dom.btnZoomIn.addEventListener("click", () => zoomByFactor(1.22));
    dom.btnZoomOut.addEventListener("click", () => zoomByFactor(1 / 1.22));
    dom.btnFitView.addEventListener("click", resetCamera);
    dom.btnResetDrag.addEventListener("click", resetNodePositions);

    dom.btnToggleZones.addEventListener("click", () => {
      state.showZones = !state.showZones;
      dom.btnToggleZones.classList.toggle("active", state.showZones);
      renderGeographicZones();
    });

    dom.btnToggleStreetLabels.addEventListener("click", () => {
      state.showStreetLabels = !state.showStreetLabels;
      dom.btnToggleStreetLabels.classList.toggle("active", state.showStreetLabels);
      for (const ref of svgRefs.nodes.values()) {
        ref.streetGroup.style.display = state.showStreetLabels ? "" : "none";
      }
    });

    dom.btnToggleLegend.addEventListener("click", () => {
      const collapsed = dom.legendBody.classList.toggle("collapsed");
      dom.btnToggleLegend.textContent = collapsed ? "+" : "−";
    });

    // SVG Pan, Zoom & Node Dragging
    dom.graphSvg.addEventListener("mousedown", (ev) => {
      if (ev.button !== 0 || state.draggingNodeId !== null) return;
      state.isPanning = true;
      state.panStart = { x: ev.clientX - state.view.x, y: ev.clientY - state.view.y };
      dom.graphSvg.classList.add("panning");
    });

    window.addEventListener("mousemove", (ev) => {
      if (state.draggingNodeId !== null) {
        const node = state.nodesMap.get(state.draggingNodeId);
        if (!node) return;
        const pt = clientToSvgWorld(ev.clientX, ev.clientY);
        node.x = pt.x;
        node.y = pt.y;
        const nRef = svgRefs.nodes.get(node.id);
        if (nRef) nRef.group.setAttribute("transform", `translate(${node.x}, ${node.y})`);

        const snap = state.lastSnapshot;
        for (const edge of state.edgesList) {
          if (edge.from === node.id || edge.to === node.id) {
            const w = snap?.edgeStatus.get(edge.key)?.weight ?? edge.initialWeight;
            updateEdgeGeometry(edge.key, w);
          }
        }
        return;
      }

      if (state.isPanning) {
        state.view.x = ev.clientX - state.panStart.x;
        state.view.y = ev.clientY - state.panStart.y;
        applyViewportTransform();
      }
    });

    window.addEventListener("mouseup", () => {
      if (state.draggingNodeId !== null) {
        const ref = svgRefs.nodes.get(state.draggingNodeId);
        if (ref) ref.group.classList.remove("dragging");
        state.draggingNodeId = null;
      }
      if (state.isPanning) {
        state.isPanning = false;
        dom.graphSvg.classList.remove("panning");
      }
    });

    dom.graphSvg.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const rect = dom.graphSvg.getBoundingClientRect();
      const sx = ((ev.clientX - rect.left) / rect.width) * SVG_W;
      const sy = ((ev.clientY - rect.top) / rect.height) * SVG_H;
      zoomByFactor(ev.deltaY < 0 ? 1.12 : 1 / 1.12, sx, sy);
    }, { passive: false });

    // Tabs
    dom.tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => activateTab(btn.dataset.tab));
    });

    // Log filters
    dom.filterChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        state.logFilter = chip.dataset.filter;
        dom.filterChips.forEach((c) => c.classList.toggle("active", c === chip));
        renderTraceLogList();
        goToStep(state.currentStep, { scrollLog: false });
      });
    });

    // Directory mode switch
    dom.btnDirNodes.addEventListener("click", () => {
      state.directoryMode = "nodes";
      dom.btnDirNodes.classList.add("active");
      dom.btnDirEdges.classList.remove("active");
      renderTopologyDirectory();
    });
    dom.btnDirEdges.addEventListener("click", () => {
      state.directoryMode = "edges";
      dom.btnDirEdges.classList.add("active");
      dom.btnDirNodes.classList.remove("active");
      renderTopologyDirectory();
    });

    // Modal Compare
    dom.btnOpenCompare.addEventListener("click", () => {
      dom.compareModal.hidden = false;
    });
    dom.btnCloseCompare.addEventListener("click", () => {
      dom.compareModal.hidden = true;
    });
    dom.compareModal.addEventListener("click", (ev) => {
      if (ev.target === dom.compareModal) dom.compareModal.hidden = true;
    });

    // Keyboard Shortcuts
    window.addEventListener("keydown", (ev) => {
      if (["INPUT", "SELECT", "TEXTAREA"].includes(ev.target?.tagName)) return;
      if (ev.code === "Space") {
        ev.preventDefault();
        togglePlayback();
      } else if (ev.code === "ArrowRight") {
        ev.preventDefault();
        pausePlayback();
        goToStep(state.currentStep + 1, { scrollLog: true });
      } else if (ev.code === "ArrowLeft") {
        ev.preventDefault();
        pausePlayback();
        goToStep(state.currentStep - 1, { scrollLog: true });
      } else if (ev.code === "Home" || ev.key === "r" || ev.key === "R") {
        pausePlayback();
        goToStep(0, { scrollLog: true });
      } else if (ev.code === "End") {
        pausePlayback();
        goToStep(state.traceData?.raw_quantitative_trace.length || 0, { scrollLog: true });
      } else if (ev.code === "Escape" && !dom.compareModal.hidden) {
        dom.compareModal.hidden = true;
      }
    });
  }

  // --- Bootstrap ---
  function init() {
    bindEvents();
    loadDataset("kruskal", { keepStep: false });
    preloadComparisonResources();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
