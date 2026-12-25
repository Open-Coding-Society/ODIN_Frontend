// The eye-tracking demo: a browser version of three eye-movement tasks, played with the pointer
// because a web page cannot see the eyes. It measures each task, shows the scores and saves the
// run to the signed-in account (POST /api/odin/assessments). The backend works the scores out
// again from the measures and keeps its own; the page's copy of the rule is only for showing a
// score to a visitor who is not signed in.

import { loginAddress, refusedText } from './account.js';
import { fill, h } from './dom.js';

// Distances are measured as if the box were this many pixels wide, so a run on a phone and a
// run on a wide screen are scored the same way.
export const REFERENCE_WIDTH = 800;
export const FOLLOW_MS = 15000;
export const HOLD_MS = 8000;
export const JUMP_TRIALS = 8;
export const JUMP_LIMIT_MS = 2000;
// How close the pointer must be to the moving dot to count as on it, in reference pixels.
export const ON_TARGET_PX = 40;
// Where a run waits while its visitor signs in to save it.
export const PENDING_KEY = 'odin.eye-test.pending';

const mean = (values) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);
const clamp = (value, low = 0, high = 100) => Math.max(low, Math.min(high, value));
const round = (value, places = 1) => Math.round(value * 10 ** places) / 10 ** places;

// Where the moving dot is `ms` into the follow task, in a box `width` by `height`. It starts in
// the middle, where the Begin button was, and traces a slow figure that speeds up a little.
export function followPoint(ms, width, height) {
  const t = ms / 1000;
  const phase = t + 0.02 * t * t;
  const reachX = width / 2 - 30;
  const reachY = height / 2 - 30;
  return {
    x: width / 2 + reachX * Math.sin(phase * 0.9),
    y: height / 2 + reachY * Math.sin(phase * 1.3),
  };
}

// The follow task's measures from its samples: each is the pointer's distance from the dot in
// reference pixels, or null while the pointer was outside the box. Outside counts as off the
// dot, at `outside` pixels away.
export function followMeasures(samples, outside = REFERENCE_WIDTH / 2) {
  if (samples.length === 0) return { pursuit_on_target: 0, pursuit_error_px: outside };
  const distances = samples.map((distance) => (distance === null ? outside : distance));
  const on = distances.filter((distance) => distance <= ON_TARGET_PX).length;
  return { pursuit_on_target: round(on / samples.length, 3), pursuit_error_px: round(mean(distances)) };
}

// The jump task's measures from its trials: each { hit, ms }. A target missed counts as the full
// time limit, so missing never looks faster than reaching it.
export function jumpMeasures(trials, limitMs = JUMP_LIMIT_MS) {
  if (trials.length === 0) return { saccade_latency_ms: limitMs, saccade_hit_rate: 0 };
  const times = trials.map((trial) => (trial.hit ? trial.ms : limitMs));
  const hits = trials.filter((trial) => trial.hit).length;
  return { saccade_latency_ms: Math.round(mean(times)), saccade_hit_rate: round(hits / trials.length, 3) };
}

// The hold task's measure: the pointer's mean distance from the centre, outside counting as far.
export function holdMeasures(samples, outside = REFERENCE_WIDTH / 2) {
  if (samples.length === 0) return { fixation_drift_px: outside };
  return { fixation_drift_px: round(mean(samples.map((distance) => (distance === null ? outside : distance)))) };
}

// The scores, the same rule as ODIN_Backend's model/odin_record.py scores().
export function scoreRun(measures) {
  const pursuit = clamp(measures.pursuit_on_target * 100);
  const saccade = clamp(100 - Math.max(0, measures.saccade_latency_ms - 250) / 10) * measures.saccade_hit_rate;
  const fixation = clamp(100 - measures.fixation_drift_px * 2);
  // Python rounds a half to the even number; the backend's score is the one that is kept
  const score = Math.round((pursuit + saccade + fixation) / 3);
  const band = score >= 75 ? 'steady' : score >= 50 ? 'mixed' : 'uneven';
  return {
    pursuit_score: Math.round(pursuit), saccade_score: Math.round(saccade), fixation_score: Math.round(fixation), score, band,
  };
}

// The run a visitor played before signing in, if this browser kept one.
export function readPending(storage) {
  try {
    const value = JSON.parse(storage.getItem(PENDING_KEY));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// Starts the demo in `mount`. Called by the ODIN layout once the page's content shows.
export function start({ document, mount, client, words, routes, storage = globalThis.sessionStorage, clock = globalThis.performance,
  location = globalThis.location }) {
  const say = { ...words.common, ...words.page };
  const view = document.defaultView;
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);

  // The box the tasks are played in, and its parts
  const hud = make('p', { class: 'odin__arena-hud', 'aria-live': 'polite' });
  const dot = make('span', { class: 'odin__dot', hidden: true });
  const centre = make('span', { class: 'odin__dot odin__dot--centre', hidden: true });
  const distractor = make('span', { class: 'odin__dot odin__dot--distractor', hidden: true });
  const target = make('button', { class: 'odin__dot odin__dot--target', type: 'button', hidden: true, 'aria-label': say.jump_title });
  const panelTitle = make('h2', { class: 'odin__arena-title' });
  const panelText = make('p');
  // On the start box only: this is not a medical test, and what to do after a knock to the head
  const panelNote = make('p', { class: 'odin__arena-note' });
  const panelStep = make('p', { class: 'ocs__badge' });
  const panelButton = make('button', { class: 'ocs__btn large accent fill', type: 'button' });
  // The button sits in the very middle of the box, so the follow task's dot starts under the pointer
  const panel = make('div', { class: 'odin__arena-panel' },
    make('div', { class: 'odin__arena-words' }, panelStep, panelTitle, panelText, panelNote), panelButton);
  const arena = make('div', { class: 'odin__arena', role: 'region', 'aria-label': say.arena_label },
    dot, centre, distractor, target, panel, hud);
  const pending = make('div', { class: 'ocs__callout', hidden: true });
  const results = make('section', { class: 'odin__results', hidden: true, 'aria-labelledby': 'odin-results-title', tabindex: '-1' });
  mount.replaceChildren(pending, arena, results);

  // Where the pointer is in the box, in the box's own pixels, or null while it is outside
  let pointer = null;
  const place = (event) => {
    const box = arena.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  arena.addEventListener('pointermove', place);
  arena.addEventListener('pointerdown', place);
  arena.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') pointer = null; });

  const size = () => {
    const box = arena.getBoundingClientRect();
    return { width: box.width, height: box.height, scale: REFERENCE_WIDTH / Math.max(1, box.width) };
  };
  const put = (element, { x, y }) => {
    element.style.setProperty('--odin-x', `${x}px`);
    element.style.setProperty('--odin-y', `${y}px`);
  };
  const distance = (point, scale) => (pointer === null ? null : Math.hypot(pointer.x - point.x, pointer.y - point.y) * scale);
  const wait = (ms) => new Promise((resolve) => { view.setTimeout(resolve, ms); });
  const frames = (durationMs, onFrame) => new Promise((resolve) => {
    const began = clock.now();
    const step = () => {
      const elapsed = clock.now() - began;
      if (elapsed >= durationMs) { resolve(); return; }
      onFrame(elapsed);
      view.requestAnimationFrame(step);
    };
    view.requestAnimationFrame(step);
  });

  // The panel in the middle of the box: what comes next, and the button that starts it
  function ask({ step, title, text, note, button, focus = true }) {
    panelStep.textContent = step ?? '';
    panelStep.hidden = !step;
    panelTitle.textContent = title;
    panelText.textContent = text;
    panelNote.textContent = note ?? '';
    panelNote.hidden = !note;
    panelButton.textContent = button;
    panel.hidden = false;
    hud.textContent = '';
    if (focus) panelButton.focus({ preventScroll: true });
    return new Promise((resolve) => {
      panelButton.addEventListener('click', (event) => {
        place(event);
        panel.hidden = true;
        resolve();
      }, { once: true });
    });
  }

  async function follow() {
    await ask({ step: fill(say.task, { n: 1 }), title: say.follow_title, text: say.follow_text, button: say.begin });
    const samples = [];
    const { width, height, scale } = size();
    dot.hidden = false;
    await frames(FOLLOW_MS, (elapsed) => {
      const point = followPoint(elapsed, width, height);
      put(dot, point);
      samples.push(distance(point, scale));
      hud.textContent = fill(say.seconds_left, { n: Math.ceil((FOLLOW_MS - elapsed) / 1000) });
    });
    dot.hidden = true;
    return followMeasures(samples);
  }

  async function jump() {
    await ask({ step: fill(say.task, { n: 2 }), title: say.jump_title, text: say.jump_text, button: say.begin });
    const trials = [];
    for (let trial = 0; trial < JUMP_TRIALS; trial += 1) {
      hud.textContent = fill(say.targets_left, { n: JUMP_TRIALS - trial });
      await wait(500 + Math.random() * 600);
      const { width, height } = size();
      const margin = 36;
      put(target, { x: margin + Math.random() * (width - 2 * margin), y: margin + Math.random() * (height - 2 * margin) });
      target.hidden = false;
      const shownAt = clock.now();
      trials.push(await new Promise((resolve) => {
        const timer = view.setTimeout(() => { target.removeEventListener('pointerdown', reached); resolve({ hit: false, ms: JUMP_LIMIT_MS }); }, JUMP_LIMIT_MS);
        function reached(event) {
          event.preventDefault();
          view.clearTimeout(timer);
          resolve({ hit: true, ms: clock.now() - shownAt });
        }
        target.addEventListener('pointerdown', reached, { once: true });
      }));
      target.hidden = true;
    }
    return jumpMeasures(trials);
  }

  async function hold() {
    await ask({ step: fill(say.task, { n: 3 }), title: say.hold_title, text: say.hold_text, button: say.begin });
    const samples = [];
    const { width, height, scale } = size();
    const middle = { x: width / 2, y: height / 2 };
    const reach = Math.min(width, height) * 0.32;
    put(centre, middle);
    centre.hidden = false;
    distractor.hidden = false;
    await frames(HOLD_MS, (elapsed) => {
      const t = elapsed / 1000;
      put(distractor, { x: middle.x + reach * Math.cos(t * 2.1), y: middle.y + reach * Math.sin(t * 3.3) * 0.8 });
      samples.push(distance(middle, scale));
      hud.textContent = fill(say.seconds_left, { n: Math.ceil((HOLD_MS - elapsed) / 1000) });
    });
    centre.hidden = true;
    distractor.hidden = true;
    return holdMeasures(samples);
  }

  // The scores of a run, the line under them and where saving it stands
  function showResults(measures, scores) {
    const status = make('p', { class: 'odin__status', role: 'status' });
    const actions = make('p', { class: 'ocs__links' });
    const tile = (label, value, detail) => make('div', { class: 'ocs__stat' },
      make('dt', { class: 'ocs__stat-label' }, label), make('dd', {}, make('span', { class: 'ocs__stat-value' }, value), make('span', { class: 'odin__stat-unit' }, say.score_unit)),
      detail ? make('dd', { class: 'ocs__text' }, detail) : null);
    results.replaceChildren(
      make('h2', { id: 'odin-results-title' }, say.results_title),
      make('dl', { class: 'ocs__stats' },
        tile(say.overall, scores.score, say[`about_${scores.band}`]),
        tile(say.col_follow, scores.pursuit_score, fill(say.follow_detail, { p: Math.round(measures.pursuit_on_target * 100) })),
        tile(say.col_jump, scores.saccade_score, fill(say.jump_detail, { hits: Math.round(measures.saccade_hit_rate * JUMP_TRIALS), ms: measures.saccade_latency_ms })),
        tile(say.col_hold, scores.fixation_score, fill(say.hold_detail, { px: Math.round(measures.fixation_drift_px) }))),
      make('p', { class: 'odin__aside' }, say.reminder),
      status,
      actions);
    results.hidden = false;
    results.focus();
    return { status, actions };
  }

  // Saves a run. Shows how it went in `status`, with links or a button in `actions`.
  async function save(measures, { status, actions }) {
    status.textContent = say.saving;
    actions.replaceChildren();
    const answer = await client.post('/api/odin/assessments', measures);
    if (answer.status === 201) {
      storage.removeItem(PENDING_KEY);
      status.textContent = say.saved;
      actions.replaceChildren(make('a', { class: 'ocs__btn medium accent fill', href: routes.records }, say.view_records));
      return true;
    }
    // Not signed in: the run waits in this tab, and logging in comes back here, where it is offered
    if (answer.status === 401) {
      storage.setItem(PENDING_KEY, JSON.stringify(measures));
      status.textContent = say.sign_in_to_save;
      actions.replaceChildren(make('a', { class: 'ocs__btn medium accent fill', href: loginAddress(routes.login, location) }, say.sign_in));
      return false;
    }
    // Signed in, but the account may not save, such as one waiting for an Admin
    if (answer.status === 403) {
      status.textContent = `${say.save_failed} ${refusedText(answer, { ...say, failed: '' })}`.trim();
      actions.replaceChildren(make('a', { class: 'ocs__btn medium accent', href: routes.contact }, say.contact_us));
      return false;
    }
    status.textContent = answer.status === 0 ? say.offline : say.save_failed;
    const retry = make('button', { class: 'ocs__btn medium accent', type: 'button' }, say.save_again);
    retry.addEventListener('click', () => save(measures, { status, actions }));
    actions.replaceChildren(retry);
    return false;
  }

  async function run() {
    const began = clock.now();
    const measures = { ...(await follow()), ...(await jump()), ...(await hold()) };
    measures.duration_s = round((clock.now() - began) / 1000);
    hud.textContent = '';
    const shown = showResults(measures, scoreRun(measures));
    // The box offers another run at once; the results keep the keyboard's focus
    const another = ask({ title: say.intro_title, text: say.intro_text, note: say.intro_safety, button: say.again, focus: false });
    await save(measures, shown);
    await another;
    results.hidden = true;
    return run();
  }

  // A run kept from before the visitor signed in is offered first
  const kept = readPending(storage);
  if (kept) {
    const status = make('p', { class: 'odin__status', role: 'status' }, say.pending);
    const actions = make('p', { class: 'ocs__links' });
    const keep = make('button', { class: 'ocs__btn medium accent fill', type: 'button' }, say.save_pending);
    const drop = make('button', { class: 'ocs__btn medium accent', type: 'button' }, say.discard_pending);
    keep.addEventListener('click', () => save(kept, { status, actions }));
    drop.addEventListener('click', () => { storage.removeItem(PENDING_KEY); pending.hidden = true; });
    actions.replaceChildren(keep, drop);
    pending.replaceChildren(status, actions);
    pending.hidden = false;
  }

  ask({ title: say.intro_title, text: say.intro_text, note: say.intro_safety, button: say.start }).then(run);
}
