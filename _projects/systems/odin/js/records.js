// The records page: the signed-in visitor's saved demo runs (GET /api/odin/assessments), as
// figures, a chart of the overall score over time and a table of every run.
// One run can be the account's baseline (PUT /api/odin/baseline), the way a concussion check
// compares an athlete with their own healthy result: a card compares the newest run with it, task
// by task. A backend older than baselines sends no baseline_id, and then neither part is shown.

import { refusedText } from './account.js';
import { fill, h, messageBox, s, table, tiles, when } from './dom.js';

// The figures above the chart, from the runs newest first.
export function summary(runs) {
  if (runs.length === 0) return null;
  const scores = runs.map((run) => run.score);
  return {
    count: runs.length,
    latest: scores[0],
    best: Math.max(...scores),
    average: Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length),
  };
}

// Each task's score and the overall one, as the backend names them
export const TASKS = [
  { key: 'pursuit_score', label: 'col_follow' },
  { key: 'saccade_score', label: 'col_jump' },
  { key: 'fixation_score', label: 'col_hold' },
  { key: 'score', label: 'col_overall' },
];

export const BASELINE_PATH = '/api/odin/baseline';

// The newest run beside the baseline, task by task, with how much each score moved. Null when
// there is no baseline, or when the newest run is the baseline.
export function comparison(runs, baselineId) {
  const baseline = runs.find((run) => run.id === baselineId);
  const latest = runs[0];
  if (!baseline || !latest || latest.id === baseline.id) return null;
  return {
    baseline,
    latest,
    rows: TASKS.map(({ key, label }) => ({ label, baseline: baseline[key], latest: latest[key], change: latest[key] - baseline[key] })),
  };
}

// A change in points, with its sign: +4, -3 or 0
export function signed(change) {
  return change > 0 ? `+${change}` : String(change);
}

// The chart's geometry: the plot's size and each run's point, oldest on the left.
export const CHART = { width: 640, height: 220, left: 36, right: 12, top: 12, bottom: 28 };

export function chartPoints(runs, chart = CHART) {
  const oldestFirst = [...runs].reverse();
  const span = chart.width - chart.left - chart.right;
  const rise = chart.height - chart.top - chart.bottom;
  const step = oldestFirst.length > 1 ? span / (oldestFirst.length - 1) : 0;
  return oldestFirst.map((run, index) => ({
    run,
    x: chart.left + (oldestFirst.length > 1 ? index * step : span / 2),
    y: chart.top + rise * (1 - run.score / 100),
  }));
}

// The score line: one series, in the theme's accent. Gridlines mark the band floors (50 and 75).
export function scoreChart(document, runs, say, locale) {
  const svg = (tag, attributes, ...children) => s(document, tag, attributes, ...children);
  const points = chartPoints(runs);
  const yOf = (score) => CHART.top + (CHART.height - CHART.top - CHART.bottom) * (1 - score / 100);
  const grid = [0, 50, 75, 100].map((score) => svg('g', { class: 'odin__chart-grid' },
    svg('line', { x1: CHART.left, x2: CHART.width - CHART.right, y1: yOf(score), y2: yOf(score) }),
    svg('text', { x: CHART.left - 8, y: yOf(score), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, score)));
  const line = points.length > 1
    ? svg('polyline', { class: 'odin__chart-line', points: points.map(({ x, y }) => `${x},${y}`).join(' ') })
    : null;
  const marks = points.map(({ run, x, y }) => {
    const label = fill(say.chart_point, { date: when(run.taken_at, locale), score: run.score });
    // A hit area larger than the point, so hovering near it shows the label
    return svg('g', { class: 'odin__chart-mark', tabindex: '0', role: 'img', 'aria-label': label },
      svg('title', {}, label),
      svg('circle', { class: 'odin__chart-hit', cx: x, cy: y, r: 14 }),
      svg('circle', { class: 'odin__chart-point', cx: x, cy: y, r: 5 }));
  });
  return h(document, 'figure', { class: 'odin__chart' },
    h(document, 'figcaption', {}, say.chart_title),
    svg('svg', { viewBox: `0 0 ${CHART.width} ${CHART.height}`, role: 'group', 'aria-label': say.chart_title }, grid, line, marks));
}

export function start({ document, mount, client, words, routes }) {
  const say = { ...words.common, ...words.page };
  const locale = document.documentElement.lang || undefined;

  async function load() {
    mount.replaceChildren(h(document, 'p', { class: 'odin__status', role: 'status' }, say.loading));
    const answer = await client.get('/api/odin/assessments');
    if (answer.status === 401) {
      mount.replaceChildren(messageBox(document, say.sign_in_needed, { label: say.sign_in, href: routes.login }));
      return;
    }
    if (answer.status === 403) {
      mount.replaceChildren(messageBox(document, refusedText(answer, say), { label: say.contact_us, href: routes.contact }));
      return;
    }
    if (answer.status !== 200 || !Array.isArray(answer.body?.runs)) {
      mount.replaceChildren(messageBox(document, answer.status === 0 ? say.offline : say.failed, { label: say.retry, onClick: load }));
      return;
    }
    const { runs, name, uid } = answer.body;
    // undefined from a backend that has no baselines; null for an account that has not set one
    const baselines = Object.hasOwn(answer.body, 'baseline_id');
    show(runs, name, uid, baselines, answer.body.baseline_id ?? null);
  }

  // The card that compares the newest run with the baseline, or says how to set one
  function baselineCard(runs, baselineId) {
    const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
    const compared = comparison(runs, baselineId);
    const parts = [make('h3', { id: 'odin-baseline-title' }, say.baseline_title)];
    if (compared) {
      parts.push(make('p', {}, fill(say.baseline_dates, { baseline: when(compared.baseline.taken_at, locale), latest: when(compared.latest.taken_at, locale) })),
        table(document, say.baseline_caption, [say.col_task, say.col_baseline, say.col_latest, say.col_change],
          compared.rows.map((row) => [say[row.label], row.baseline, row.latest, signed(row.change)])));
    } else {
      parts.push(make('p', {}, baselineId === null ? say.baseline_none : say.baseline_same));
    }
    parts.push(make('p', { class: 'ocs__text' }, say.baseline_note));
    return make('section', { class: 'ocs__card ocs__stack', 'aria-labelledby': 'odin-baseline-title' }, parts);
  }

  function show(runs, name, uid, baselines, baselineId) {
    const who = h(document, 'p', { class: 'odin__aside' }, fill(say.signed_in_as, { name, uid }));
    if (runs.length === 0) {
      mount.replaceChildren(who, messageBox(document, say.empty, { label: say.try_demo, href: routes.eye_test }));
      return;
    }
    const figures = summary(runs);
    const band = (run) => say[`band_${run.band}`] ?? run.band;
    const problem = h(document, 'p', { role: 'alert' });
    // Sets or clears the baseline, then shows the runs again with it
    async function choose(runId) {
      const answer = runId === null ? await client.remove(BASELINE_PATH) : await client.put(BASELINE_PATH, { id: runId });
      if (answer.status === 200) {
        show(runs, name, uid, baselines, answer.body?.baseline_id ?? runId);
        return;
      }
      problem.textContent = answer.status === 0 ? say.offline : say.baseline_failed;
    }
    const mark = (run) => {
      if (run.id === baselineId) {
        const clear = h(document, 'button', { type: 'button', class: 'ocs__btn small' }, say.clear_baseline);
        clear.addEventListener('click', () => choose(null));
        return h(document, 'span', {}, h(document, 'strong', {}, say.is_baseline), ' ', clear);
      }
      const set = h(document, 'button', { type: 'button', class: 'ocs__btn small', 'data-baseline': run.id }, say.set_baseline);
      set.addEventListener('click', () => choose(run.id));
      return set;
    };
    const headings = [say.col_date, say.col_follow, say.col_jump, say.col_hold, say.col_overall, say.col_band];
    const cells = (run) => [when(run.taken_at, locale), run.pursuit_score, run.saccade_score, run.fixation_score, run.score, band(run)];
    mount.replaceChildren(
      who,
      ...(baselines ? [baselineCard(runs, baselineId)] : []),
      tiles(document, [
        { label: say.runs, value: figures.count },
        { label: say.latest, value: `${figures.latest}${say.score_unit}` },
        { label: say.best, value: `${figures.best}${say.score_unit}` },
        { label: say.average, value: `${figures.average}${say.score_unit}` },
      ]),
      scoreChart(document, runs, say, locale),
      table(document, say.table_caption,
        baselines ? [...headings, say.col_baseline] : headings,
        runs.map((run) => (baselines ? [...cells(run), mark(run)] : cells(run)))),
      problem,
      h(document, 'p', { class: 'ocs__links' }, h(document, 'a', { class: 'ocs__btn', href: routes.eye_test }, say.try_demo)),
    );
  }

  load();
}
