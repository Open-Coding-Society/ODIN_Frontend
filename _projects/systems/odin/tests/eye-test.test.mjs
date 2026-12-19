import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  JUMP_LIMIT_MS, ON_TARGET_PX, PENDING_KEY, followMeasures, followPoint, holdMeasures, jumpMeasures, readPending, scoreRun,
} from '../js/eye-test.js';
import { chartPoints, summary } from '../js/records.js';
import { signupBars } from '../js/admin.js';
import { fill } from '../js/dom.js';

const GOOD_RUN = { pursuit_on_target: 0.8, pursuit_error_px: 22.5, saccade_latency_ms: 450, saccade_hit_rate: 1, fixation_drift_px: 5, duration_s: 42 };

test('the follow task\'s dot starts in the middle of the box and stays inside it', () => {
  assert.deepEqual(followPoint(0, 800, 500), { x: 400, y: 250 });
  for (let ms = 0; ms <= 15000; ms += 250) {
    const { x, y } = followPoint(ms, 800, 500);
    assert.ok(x >= 0 && x <= 800 && y >= 0 && y <= 500, `${ms} ms: ${x}, ${y}`);
  }
});

test('following counts the share of samples on the dot, and the pointer outside the box as off it', () => {
  const measures = followMeasures([0, ON_TARGET_PX, ON_TARGET_PX + 1, null], 400);
  assert.equal(measures.pursuit_on_target, 0.5);
  assert.equal(measures.pursuit_error_px, Math.round(((0 + 40 + 41 + 400) / 4) * 10) / 10);
  assert.deepEqual(followMeasures([], 400), { pursuit_on_target: 0, pursuit_error_px: 400 });
});

test('jumping takes the mean time, a miss counting as the whole time limit, and the share reached', () => {
  assert.deepEqual(jumpMeasures([{ hit: true, ms: 300 }, { hit: true, ms: 500 }]), { saccade_latency_ms: 400, saccade_hit_rate: 1 });
  assert.deepEqual(jumpMeasures([{ hit: true, ms: 400 }, { hit: false, ms: 0 }]), { saccade_latency_ms: (400 + JUMP_LIMIT_MS) / 2, saccade_hit_rate: 0.5 });
  assert.deepEqual(jumpMeasures([]), { saccade_latency_ms: JUMP_LIMIT_MS, saccade_hit_rate: 0 });
});

test('holding takes the mean distance from the centre', () => {
  assert.deepEqual(holdMeasures([2, 4, null], 30), { fixation_drift_px: 12 });
});

test('the score follows the backend\'s rule: perfect is 100 and steady, nothing is 0 and uneven', () => {
  const best = scoreRun({ ...GOOD_RUN, pursuit_on_target: 1, saccade_latency_ms: 200, fixation_drift_px: 0 });
  assert.deepEqual([best.score, best.band], [100, 'steady']);
  const worst = scoreRun({ ...GOOD_RUN, pursuit_on_target: 0, saccade_hit_rate: 0, fixation_drift_px: 500 });
  assert.deepEqual([worst.score, worst.band], [0, 'uneven']);
  // 80, 80 and 90 average 83.3
  assert.deepEqual(scoreRun(GOOD_RUN), { pursuit_score: 80, saccade_score: 80, fixation_score: 90, score: 83, band: 'steady' });
});

test('a run kept for after signing in is read back, and anything else is ignored', () => {
  const store = (value) => ({ getItem: (key) => (key === PENDING_KEY ? value : null) });
  assert.deepEqual(readPending(store(JSON.stringify(GOOD_RUN))), GOOD_RUN);
  for (const bad of [null, 'not json', '[1]', '3']) assert.equal(readPending(store(bad)), null);
});

test('the records sum up the runs, newest first', () => {
  assert.equal(summary([]), null);
  assert.deepEqual(summary([{ score: 60 }, { score: 90 }, { score: 75 }]), { count: 3, latest: 60, best: 90, average: 75 });
});

test('the records chart puts the oldest run on the left and a higher score higher', () => {
  const points = chartPoints([{ score: 100 }, { score: 0 }]);
  assert.ok(points[0].run.score === 0 && points[1].run.score === 100);
  assert.ok(points[0].x < points[1].x && points[1].y < points[0].y);
});

test('the sign-ups chart gives each day a bar from the zero line, the busiest day the tallest', () => {
  const bars = signupBars([{ date: '2026-12-01', count: 0 }, { date: '2026-12-02', count: 4 }, { date: '2026-12-03', count: 2 }]);
  assert.equal(bars[0].height, 0);
  assert.ok(bars[1].height > bars[2].height && bars[2].height > 0);
  assert.equal(bars[1].y + bars[1].height, bars[2].y + bars[2].height);
});

test('fill puts values in their places and leaves an unknown one as written', () => {
  assert.equal(fill('Task {n} of 3, {x}', { n: 2 }), 'Task 2 of 3, {x}');
});

test('the start box says this is not a medical test and what to do after a knock to the head', () => {
  const code = readFileSync(new URL('../js/eye-test.js', import.meta.url), 'utf8');
  assert.match(code, /ask\(\{ title: say\.intro_title, text: say\.intro_text, note: say\.intro_safety, button: say\.start \}\)/);
  const ui = readFileSync(new URL('../data/ui.yml', import.meta.url), 'utf8');
  assert.match(ui, /^ {2}intro_safety: "This is not a medical test\. If you have hit your head and feel unwell, stop and see a doctor\."$/m);
});
