import assert from 'node:assert/strict';
import { test } from 'node:test';

import { accountFacts, matchAccounts, start } from '../js/admin.js';
import { fakeDocument, focus, h } from './fake-dom.mjs';

// Each word is its own name, so a test can look for it
const KEYS = ['back', 'no_runs', 'not_given', 'forbidden', 'sign_in_needed', 'sign_in', 'account_chart_title', 'score_unit',
  'chart_point', 'chart_bar', 'col_uid', 'col_email', 'col_school', 'col_signed_up', 'before_tracking'];
const say = { ...Object.fromEntries(KEYS.map((key) => [key, key])), open_account: 'Open {name}' };
const RUN = {
  id: 1, taken_at: '2026-12-01T12:00:00Z', score: 64, band: 'mixed', pursuit_score: 80, saccade_score: 70, fixation_score: 42,
  measures: { pursuit_on_target: 0.8, pursuit_error_px: 22.5, saccade_latency_ms: 450, saccade_hit_rate: 1, fixation_drift_px: 29, duration_s: 42 },
};
const HOP = {
  id: 2, uid: 'hop', name: 'Grace Hopper', email: 'hop@example.com', role: 'User', school: 'Unknown', active: true,
  last_verified: null, signed_up_at: null, run_count: 1, latest_score: 64, runs: [RUN],
};
const INDY = { ...HOP, id: 3, uid: 'indy', name: 'Indy Technologist', email: '?', run_count: 0, latest_score: null, runs: [] };

const settled = () => new Promise((done) => { setImmediate(done); });

async function page(status, accounts) {
  const mount = h('div');
  const body = { account_count: 2, active_count: 2, run_count: 1, signups: { total: 0, last_7_days: 0, by_day: [], latest: [] }, accounts };
  const client = { get: async () => ({ status, body }) };
  start({ document: fakeDocument(mount), mount, client, words: { common: {}, page: say }, routes: { login: '/login' } });
  await settled();
  const button = (label) => mount.querySelectorAll('[aria-label]').find((found) => found.getAttribute('aria-label') === label);
  return { mount, button };
}

test('an account lists what the backend sends about it, and leaves out a detail it does not have', () => {
  const facts = Object.fromEntries(accountFacts({ ...INDY, email: '?', school: 'Unknown' }, say));
  assert.equal(facts.col_uid, 'indy');
  for (const name of ['col_email', 'col_school', 'col_signed_up']) assert.ok(!(name in facts), `${name} is shown`);
  assert.doesNotMatch(JSON.stringify(facts), /not_given|before_tracking|Unknown|"\?"/);
});

test('the accounts are cards, with no "?", "Unknown" or empty details, and a search and a status filter', async () => {
  const { mount } = await page(200, [HOP, { ...INDY, email: '?', school: 'Unknown', active: false }]);
  const cards = mount.querySelectorAll('[data-account]');
  assert.equal(cards.length, 2);
  assert.doesNotMatch(mount.textContent, /Unknown|before_tracking|not_given/);
  assert.equal(mount.querySelectorAll('[class="ocs__table"]').length, 0);
  assert.deepEqual(matchAccounts([HOP, { ...INDY, active: false }], '', 'waiting').map((a) => a.uid), ['indy']);
  assert.deepEqual(matchAccounts([HOP, INDY], 'HOP', 'all').map((a) => a.uid), ['hop']);
  assert.deepEqual(matchAccounts([HOP, { ...INDY, email: '?' }], '?', 'all').map((a) => a.uid), []);
});

test('pressing an account opens its details and scores, and the way back lists every account again', async () => {
  const { mount, button } = await page(200, [HOP, INDY]);
  await button('Open Grace Hopper').press();
  assert.match(mount.textContent, /hop@example\.com/);
  assert.match(mount.textContent, /account_chart_title/);
  assert.doesNotMatch(mount.textContent, /Indy Technologist/);
  assert.equal(focus.element.textContent, 'Grace Hopper');
  await mount.querySelectorAll('[type="button"]').find((found) => found.textContent === 'back').press();
  await settled();
  assert.ok(button('Open Indy Technologist'));
});

test('an account without a run says so', async () => {
  const { mount, button } = await page(200, [HOP, INDY]);
  await button('Open Indy Technologist').press();
  assert.match(mount.textContent, /no_runs/);
});

test('a visitor who is not an Admin sees no account and no run', async () => {
  for (const status of [401, 403]) {
    const { mount } = await page(status, [HOP, INDY]);
    assert.doesNotMatch(mount.textContent, /Grace Hopper|hop@example/);
    assert.match(mount.textContent, status === 401 ? /sign_in_needed/ : /forbidden/);
    // Nor the admin page's tabs: the message is all there is
    assert.equal(mount.querySelectorAll('[data-view]').length, 0);
  }
});
