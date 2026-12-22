// MapEvolve demo: replays saved routing decisions from ./data.json.
// No other network requests and no model calls.
"use strict";

const STEPS = [
  { key: "features", name: "Local features" },
  { key: "jev", name: "Jev probabilities" },
  { key: "action", name: "Action rule" },
  { key: "candidates", name: "Candidate models" },
  { key: "picks", name: "Three strategies" },
];

const STRATEGIES = [
  { key: "economy", name: "Economy" },
  { key: "balanced", name: "Balanced" },
  { key: "intelligence", name: "Intelligence" },
];

const QUERY_TYPES = {
  landmark_identification: "Landmark identification",
  cross_view_matching: "Cross-view matching",
  temporal_comparison: "Time comparison",
  spatial_reasoning: "Spatial reasoning",
  factual_retrieval: "Factual retrieval",
};

const DIFFICULTIES = { easy: "Easy", moderate: "Moderate", hard: "Hard" };

const FLAGS = [
  ["answerable_from_inputs", "Answerable from the inputs"],
  ["needs_pair_verification", "Needs pair verification"],
  ["needs_image_retrieval", "Needs image retrieval"],
  ["needs_external_tools", "Needs external tools"],
];

// Rules are checked in this order; the first that applies fires.
const RULES = [
  { names: ["decline"], label: "Decline (no VLM call)" },
  { names: ["use_tools", "tools"], label: "Use tools" },
  { names: ["retrieve", "retrieve_then_answer"], label: "Retrieve" },
  { names: ["verify_then_answer", "verify"], label: "Verify, then answer" },
  { names: ["answer"], label: "Answer" },
];

const PLAY_INTERVAL_MS = 2400;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = { data: null, caseIndex: 0, step: 0, timer: null };

const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function append(parent, ...children) {
  children.forEach((child) => child && parent.append(child));
  return parent;
}

const fmt3 = (n) => Number(n).toFixed(3);
const fmt2 = (n) => Number(n).toFixed(2);
const money = (n) => `$${fmt3(n)}`;
const humanize = (s) => String(s).replace(/_/g, " ");

function topKey(probs) {
  return Object.keys(probs).reduce((a, b) => (probs[b] > probs[a] ? b : a));
}

function ruleIndex(actionName) {
  const i = RULES.findIndex((rule) => rule.names.includes(actionName));
  return i === -1 ? RULES.length - 1 : i;
}

function ruleLabel(actionName) {
  const i = RULES.findIndex((rule) => rule.names.includes(actionName));
  return i === -1 ? humanize(actionName) : RULES[i].label;
}

/* ---------- Case picker and case card ---------- */

function renderCaseList() {
  const list = $("case-list");
  list.replaceChildren();
  state.data.cases.forEach((c, i) => {
    const button = el("button", "case-button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(i === state.caseIndex));
    append(
      button,
      el("span", "case-button-title", c.title),
      el("span", "case-button-meta", `${QUERY_TYPES[c.query_type] || humanize(c.query_type)} · ${c.images.length === 2 ? "image pair" : "single image"}`),
    );
    button.addEventListener("click", () => selectCase(i));
    list.append(button);
  });
}

function renderCaseCard(c) {
  const card = $("case-card");
  card.replaceChildren();
  const title = el("h2", "", c.title);
  title.id = "case-title";
  const difficulty = DIFFICULTIES[c.labelled_difficulty] || c.labelled_difficulty;
  const meta = el("p", "case-meta", `${c.id} · ${QUERY_TYPES[c.query_type] || humanize(c.query_type)} · labelled ${difficulty.toLowerCase()}`);
  const question = el("blockquote", "case-question", `“${c.question}”`);

  const placeholders = el("div", "placeholders");
  c.images.forEach((text, i) => {
    const fig = el("figure", "placeholder");
    fig.setAttribute("role", "img");
    const label = c.images.length === 2 ? `Image ${"AB"[i]}` : "Image";
    fig.setAttribute("aria-label", `${label}, photo not shown: ${text}`);
    append(fig, el("span", "placeholder-label", `${label} · photo not shown`), el("span", "", text));
    placeholders.append(fig);
  });

  const truth = el("p", "case-truth");
  append(truth, el("strong", "", "Expected answer: "), document.createTextNode(c.truth));
  append(card, title, meta, question, placeholders, truth);
}

/* ---------- Step panels ---------- */

function stepShell(index, intro) {
  const section = el("section", "step");
  section.dataset.step = String(index);
  section.setAttribute("aria-labelledby", `step-title-${index}`);
  const heading = el("h3", "step-heading");
  heading.id = `step-title-${index}`;
  append(heading, el("span", "step-num", `Step ${index + 1} of ${STEPS.length}`), el("span", "", STEPS[index].name));
  append(section, heading);
  if (intro) section.append(el("p", "step-intro", intro));
  return section;
}

function rowTable(rows, caption) {
  const table = el("table", "feature-table");
  table.append(el("caption", "visually-hidden", caption));
  const body = el("tbody");
  rows.forEach(([label, value]) => {
    const tr = el("tr");
    const th = el("th", "", label);
    th.scope = "row";
    append(tr, th, el("td", "", value));
    body.append(tr);
  });
  table.append(body);
  return table;
}

function renderFeatures(c) {
  const f = c.features;
  const isPair = c.images.length === 2;
  const section = stepShell(0, isPair
    ? "Before any model sees the query, cheap local checks compare the two photos: SIFT keypoints with a RANSAC geometric check, color histograms, a perceptual hash and EXIF dates."
    : "Before any model sees the query, cheap local checks look at the inputs.");
  if (isPair) {
    section.append(rowTable([
      ["Color histogram similarity", fmt3(f.histogram_similarity)],
      ["Perceptual hash (dHash) similarity", fmt3(f.dhash_similarity)],
      ["SIFT keypoint matches", f.good_matches],
      ["RANSAC inliers", f.inliers],
      ["Inlier ratio", fmt3(f.inlier_ratio)],
      ["Viewpoint", humanize(f.viewpoint)],
      ["Brightness gap", fmt3(f.brightness_gap)],
      ["EXIF year gap", `${f.exif_year_gap} years`],
    ], "Local features for this image pair"));
  } else {
    section.append(rowTable([
      ["Images", f.n_images],
      ["Building record supplied", f.has_evidence ? "Yes" : "No"],
    ], "Inputs for this single-image query"));
    section.append(el("p", "feature-note", "Pixel features such as SIFT matches are computed only for image pairs. For a single image, the router's log keeps only the image count and whether a record was supplied."));
  }
  return section;
}

let barGroupCount = 0;

function barGroup(title, entries, { markTop = true } = {}) {
  const group = el("div", "bar-group");
  const heading = el("h4", "bar-group-title", title);
  heading.id = `bar-group-${(barGroupCount += 1)}`;
  const list = el("ul", "bar-list");
  list.setAttribute("aria-labelledby", heading.id);
  const top = Math.max(...entries.map(([, p]) => p));
  entries.forEach(([label, p]) => {
    const row = el("li", markTop && p === top ? "bar-row is-top" : "bar-row");
    const labelRow = el("div", "bar-label");
    append(labelRow, el("span", "", label), el("span", "", fmt2(p)));
    const track = el("div", "bar-track");
    track.setAttribute("aria-hidden", "true");
    const fill = el("div", "bar-fill");
    fill.style.setProperty("--w", `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`);
    track.append(fill);
    append(row, labelRow, track);
    list.append(row);
  });
  append(group, heading, list);
  return group;
}

function renderJev(c) {
  const j = c.jev;
  const section = stepShell(1, "Jev, TypeSafe's judge model, answers seven typed questions about the query in one call and returns probabilities. Jev describes the query; it never names a model.");
  const grid = el("div", "jev-grid");
  append(
    grid,
    barGroup("Query type", Object.entries(j.query_type_p).map(([k, p]) => [QUERY_TYPES[k] || humanize(k), p])),
    barGroup("Difficulty", Object.entries(j.difficulty_p).map(([k, p]) => [DIFFICULTIES[k] || k, p])),
    barGroup("Action signals", FLAGS.map(([k, label]) => [label, j[k]]), { markTop: false }),
  );
  section.append(grid);
  section.append(el("p", "jev-extra", `Visual expertise needed: ${humanize(j.visual_expertise)}. Jev call time in this run: ${fmt2(j.latency_s)} s.`));
  return section;
}

function renderAction(c) {
  const section = stepShell(2, "Ordered rules turn Jev's description into an action. They are checked from the top, and the first that applies fires. Decline ends the query without a VLM call.");
  const fired = ruleIndex(c.action.name);
  const list = el("ol", "rule-list");
  RULES.forEach((rule, i) => {
    const item = el("li", i === fired ? "rule is-fired" : "rule");
    const status = i === fired ? "fired" : i < fired ? "did not apply" : "not reached";
    append(item, el("span", "", rule.label), el("span", "rule-state", status));
    if (i === fired) item.setAttribute("aria-current", "true");
    list.append(item);
  });
  section.append(list);
  const reason = el("p", "reason");
  append(reason, el("strong", "", "Logged reason: "), el("code", "", c.action.reason));
  section.append(reason);
  return section;
}

function renderCandidates(c) {
  const section = stepShell(3, `For each eligible model, the router estimates quality from Jev's probabilities and a frozen table of past grades, then ranks them by utility = 0.60 × quality − 0.25 × cost − 0.15 × latency, with cost and latency log-scaled to 0–1 across eligible models.`);
  const pickModel = c.picks.balanced.model;
  const wrap = el("div", "table-scroll");
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", "Candidate models table");
  const table = el("table", "candidate-table");
  table.append(el("caption", "visually-hidden", `The six highest-utility models for this query. ${pickModel} ranks first and is Balanced's pick.`));
  const head = el("thead");
  const hr = el("tr");
  [["#", "num", "Rank"], ["Model", ""], ["Utility", "num"], ["Quality", "num", "Adjusted quality (estimated)"], ["Cost/1k", "num", "Estimated cost per 1,000 queries"], ["Latency", "num", "Estimated latency"]].forEach(([t, cls, full]) => {
    const th = el("th", cls, t);
    if (full) th.setAttribute("aria-label", full);
    th.scope = "col";
    hr.append(th);
  });
  head.append(hr);
  const body = el("tbody");
  c.candidates.forEach((m, i) => {
    const tr = el("tr", m.model === pickModel ? "is-pick" : "");
    const model = el("td", "model-cell");
    model.append(el("div", "", m.model));
    if (m.model === pickModel) model.append(el("span", "tag tag-balanced", "Balanced's pick"));
    if (m.model === c.picks.economy.model) model.append(el("span", "tag tag-economy", "Economy's model"));
    if (m.model === c.picks.intelligence.model) model.append(el("span", "tag tag-intelligence", "Intelligence's model"));
    append(
      tr,
      el("td", "num", i + 1),
      model,
      el("td", "num utility", fmt3(m.utility)),
      el("td", "num", fmt3(m.adjusted_quality)),
      el("td", "num", money(m.est_cost_per_1k)),
      el("td", "num", `${m.est_latency_s.toFixed(1)} s`),
    );
    body.append(tr);
  });
  append(table, head, body);
  wrap.append(table);
  section.append(wrap);
  section.append(el("p", "table-note", "Quality is the adjusted quality estimate. Quality, cost per 1,000 queries and latency are the router's estimates before the call. Step 5 shows what each call actually cost."));
  return section;
}

function renderPicks(c) {
  const section = stepShell(4, "The same query under each strategy, with the saved answer, its VLM cost and the grade.");
  const truth = el("p", "truth-line");
  append(truth, el("strong", "", "Expected answer: "), document.createTextNode(c.truth));
  section.append(truth);
  const grid = el("div", "pick-grid");
  STRATEGIES.forEach((s) => {
    const p = c.picks[s.key];
    const card = el("article", `pick pick-${s.key}`);
    card.setAttribute("aria-label", `${s.name}: ${p.model}, ${p.correct ? "right" : "wrong"}`);
    append(card, el("h3", "", s.name), el("p", "pick-model", p.model), el("blockquote", "pick-answer", p.answer));
    const facts = el("dl", "pick-facts");
    const cost = el("dd", "", money(p.cost_per_1k));
    if (p.cost_estimated) {
      cost.append(document.createTextNode(" "));
      const mark = el("span", "est-mark", "est.");
      mark.title = "Estimated cost";
      cost.append(mark);
    }
    append(
      facts,
      el("dt", "", "Cost / 1,000 queries"), cost,
      el("dt", "", "Result"), el("dd", "verdict", p.correct ? "✓ Right" : "✗ Wrong"),
    );
    card.append(facts);
    grid.append(card);
  });
  section.append(grid);
  return section;
}

const RENDERERS = [renderFeatures, renderJev, renderAction, renderCandidates, renderPicks];

/* ---------- Step navigation ---------- */

function stepSummary(c, i) {
  switch (STEPS[i].key) {
    case "features":
      return c.images.length === 2
        ? `${c.features.inliers} RANSAC inliers, viewpoint ${humanize(c.features.viewpoint)}.`
        : `Single image, building record ${c.features.has_evidence ? "supplied" : "not supplied"}.`;
    case "jev": {
      const t = topKey(c.jev.query_type_p);
      const d = topKey(c.jev.difficulty_p);
      return `Most likely ${QUERY_TYPES[t] || humanize(t)} at ${fmt2(c.jev.query_type_p[t])}, ${DIFFICULTIES[d] || d} at ${fmt2(c.jev.difficulty_p[d])}.`;
    }
    case "action":
      return `${ruleLabel(c.action.name)} fired.`;
    case "candidates":
      return `Balanced picks ${c.picks.balanced.model}, utility ${fmt3(c.candidates[0].utility)}.`;
    case "picks":
      return STRATEGIES.map((s) => `${s.name} ${c.picks[s.key].correct ? "right" : "wrong"}, ${money(c.picks[s.key].cost_per_1k)}`).join("; ") + ".";
    default:
      return "";
  }
}

function announce(text) {
  const live = $("live");
  live.textContent = "";
  // A fresh text node after clearing makes screen readers repeat identical messages.
  window.setTimeout(() => { live.textContent = text; }, 30);
}

function renderStepList() {
  const list = $("step-list");
  list.replaceChildren();
  STEPS.forEach((s, i) => {
    const li = el("li");
    const button = el("button", "step-tab");
    button.type = "button";
    append(button, el("span", "step-num", `Step ${i + 1}`), el("span", "step-name", s.name));
    button.addEventListener("click", () => { stopPlay(); goTo(i); });
    li.append(button);
    list.append(li);
  });
}

function updateStepUI() {
  const showAll = reducedMotion.matches;
  const steps = $("steps");
  steps.classList.toggle("show-all", showAll);
  steps.querySelectorAll(".step").forEach((section) => {
    const i = Number(section.dataset.step);
    section.hidden = !showAll && i !== state.step;
    section.classList.toggle("animate", !showAll);
  });
  $("step-list").querySelectorAll(".step-tab").forEach((button, i) => {
    if (i === state.step) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    button.classList.toggle("is-done", i < state.step);
  });
  $("back-button").disabled = state.step === 0;
  $("next-button").disabled = state.step === STEPS.length - 1;
}

function goTo(i, { announceIt = true, prefix = "" } = {}) {
  state.step = Math.max(0, Math.min(STEPS.length - 1, i));
  updateStepUI();
  if (announceIt) {
    const c = state.data.cases[state.caseIndex];
    announce(`${prefix}Step ${state.step + 1} of ${STEPS.length}: ${STEPS[state.step].name}. ${stepSummary(c, state.step)}`);
  }
}

function renderSteps() {
  const c = state.data.cases[state.caseIndex];
  $("steps").replaceChildren(...RENDERERS.map((render) => render(c)));
}

function selectCase(i) {
  stopPlay();
  state.caseIndex = i;
  $("case-list").querySelectorAll(".case-button").forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
  const c = state.data.cases[i];
  renderCaseCard(c);
  renderSteps();
  if (reducedMotion.matches) {
    state.step = 0;
    updateStepUI();
    announce(`Query: ${c.title}. All five steps are shown below.`);
  } else {
    goTo(0, { prefix: `Query: ${c.title}. ` });
  }
}

/* ---------- Play ---------- */

function setPlayButton(playing) {
  const button = $("play-button");
  button.setAttribute("aria-pressed", String(playing));
  button.textContent = playing ? "Pause" : "Play";
}

function stopPlay() {
  if (state.timer) window.clearInterval(state.timer);
  state.timer = null;
  setPlayButton(false);
}

function startPlay() {
  if (reducedMotion.matches) return;
  if (state.step === STEPS.length - 1) goTo(0);
  setPlayButton(true);
  state.timer = window.setInterval(() => {
    if (state.step >= STEPS.length - 1) { stopPlay(); return; }
    goTo(state.step + 1);
    if (state.step === STEPS.length - 1) stopPlay();
  }, PLAY_INTERVAL_MS);
}

function applyMotionPreference() {
  stopPlay();
  const showAll = reducedMotion.matches;
  $("play-button").hidden = showAll;
  $("back-button").hidden = showAll;
  $("next-button").hidden = showAll;
  $("step-list").hidden = showAll;
  $("stepper").hidden = showAll;
  updateStepUI();
}

/* ---------- Start ---------- */

function init(data) {
  state.data = data;
  renderCaseList();
  renderStepList();
  $("back-button").addEventListener("click", () => { stopPlay(); goTo(state.step - 1); });
  $("next-button").addEventListener("click", () => { stopPlay(); goTo(state.step + 1); });
  $("play-button").addEventListener("click", () => (state.timer ? stopPlay() : startPlay()));
  reducedMotion.addEventListener("change", applyMotionPreference);
  selectCase(0);
  applyMotionPreference();
}

fetch("./data.json")
  .then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(init)
  .catch(() => {
    const card = $("case-card");
    card.replaceChildren(el("p", "load-error", "The saved runs could not be loaded. Reload the page to try again."));
  });
