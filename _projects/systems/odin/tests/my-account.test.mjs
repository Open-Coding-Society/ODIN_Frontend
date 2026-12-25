import assert from 'node:assert/strict';
import { test } from 'node:test';

import { details, initials, start } from '../js/my-account.js';
import { pageContext } from '../js/page.js';
import { showPart, watchSignUp, withReturn } from '../js/sign-in.js';
import { fakeDocument, h } from './fake-dom.mjs';

const page = Object.fromEntries(['sign_in_needed', 'sign_in', 'failed', 'profile_title', 'runs_title', 'logout', 'logout_failed', 'col_name', 'col_uid', 'col_email',
  'col_role', 'col_school', 'empty', 'try_demo', 'signed_in_as', 'loading', 'retry', 'account_waiting', 'contact_us'].map((key) => [key, key]));

async function shown(answers, removed = 200) {
  const mount = h('div');
  const location = { href: '' };
  const client = { get: async (path) => answers[path], remove: async () => ({ status: removed }) };
  await start({ document: fakeDocument(mount), mount, client, words: { common: {}, page }, routes: { home: '/', login: '/login', contact: '/contact/', eye_test: '/product/#odin-demo' }, location });
  await new Promise((done) => { setImmediate(done); });
  return { mount, location };
}
const HOP = { uid: 'hop', name: 'Grace Hopper', email: '?', role: 'User', school: '' };
const IN = { '/api/id': { status: 200, body: HOP }, '/api/odin/assessments': { status: 200, body: { uid: 'hop', name: 'Grace Hopper', runs: [] } } };

test('a detail the account does not have is left out', () => {
  assert.deepEqual(details(HOP, page), [['col_name', 'Grace Hopper'], ['col_uid', 'hop'], ['col_role', 'User']]);
});

test('initials are the first and last words of a name', () => {
  assert.deepEqual(['Grace Hopper', 'Ada B Lovelace', 'toby'].map(initials), ['GH', 'AL', 'T']);
});

test('the account shows its details and its runs, and log out is at the end of the profile and goes home', async () => {
  const { mount, location } = await shown(IN);
  assert.match(mount.textContent, /Grace Hopper[\s\S]*empty/);
  // Log out is the last thing in the profile's own column
  await mount.children[0].children[0].children[1].children[0].press();
  assert.equal(location.href, '/');
});

test('a log out that fails says so and stays', async () => {
  const { mount, location } = await shown(IN, 500);
  await mount.children[0].children[0].children[1].children[0].press();
  assert.equal(location.href, '');
  assert.match(mount.textContent, /logout_failed/);
});

test('a visitor who is not signed in is asked to log in', async () => {
  const { mount } = await shown({ '/api/id': { status: 401, body: null } });
  assert.match(mount.textContent, /sign_in_needed/);
  assert.doesNotMatch(mount.textContent, /logout/);
});

test('an account waiting for an Admin is told so, and is not asked to log in again', async () => {
  const { mount } = await shown({ '/api/id': { status: 403, body: { message: 'Account pending verification.' } } });
  assert.match(mount.textContent, /account_waiting/);
  assert.doesNotMatch(mount.textContent, /sign_in/);
  assert.equal(mount.byTag('a')[0].getAttribute('href'), '/contact/');
});

test('while a sign-up is sent the page says the account is being made, and stops when it is done', () => {
  const state = h('span', { 'data-sign-up-state': '' });
  const line = h('p', { 'data-sign-up-busy': 'Creating' });
  let changed;
  class Observer { constructor(run) { changed = run; } observe() {} }
  watchSignUp(h('div', {}, line, state), { Observer });
  assert.equal(line.textContent, '');
  state.setAttribute('class', 'pending');
  changed();
  assert.equal(line.textContent, 'Creating');
  state.setAttribute('class', 'success');
  changed();
  assert.equal(line.textContent, '');
});

test('the sign-in page shows one part at a time and goes to the account unless it was given a place', () => {
  const login = h('section', { 'data-sign-in-part': 'login' });
  const signup = h('section', { 'data-sign-in-part': 'signup' });
  const tab = h('button', { 'data-sign-in-tab': 'signup' });
  showPart(h('div', {}, login, signup, tab), 'signup');
  assert.deepEqual([login.hidden, signup.hidden, tab.getAttribute('aria-pressed')], [true, false, 'true']);
  assert.equal(withReturn('http://x/login', '/account/'), 'http://x/login?returnTo=%2Faccount%2F');
  assert.equal(withReturn('http://x/login?returnTo=%2Fabout%2F', '/account/'), 'http://x/login?returnTo=%2Fabout%2F');
});

test('the menu, the hubs and the footer follow the lists in the config, in their order', () => {
  const pages = ['home', 'about', 'product', 'contact'].map((name) => ({ name, title: name, menu: name }));
  const routes = Object.fromEntries(pages.map(({ name }) => [name, `/${name}/`]));
  const context = pageContext({ site: { name: 'ODIN' }, pages, page: { title: 'About', sections: [{ name: 'team' }, { name: 'team_one' }] }, name: 'about', routes,
    lists: { menu: ['home', 'product', 'about'], hubs: ['product', 'about', 'missing'], footer: ['contact'] } });
  assert.deepEqual(context.menu.map(({ name }) => name), ['home', 'product', 'about']);
  assert.deepEqual(context.hubs.map(({ name }) => name), ['product']);
  assert.deepEqual(context.more.map(({ name }) => name), ['contact']);
  assert.deepEqual(context.team.map(({ name }) => name), ['team_one']);
});

// A run as the backend sends it: id, date and the four scores
const run = (id, day, [follow, jump, hold, overall]) => ({ id, taken_at: `2026-12-${day}T10:00:00Z`, pursuit_score: follow,
  saccade_score: jump, fixation_score: hold, score: overall, band: 'steady' });
const RUNS = [run(3, 12, [70, 60, 80, 70]), run(2, 10, [80, 70, 85, 78]), run(1, 8, [75, 65, 90, 76])];
const baselinePage = { ...page, ...Object.fromEntries(['baseline_title', 'baseline_none', 'baseline_same', 'baseline_dates', 'baseline_caption',
  'baseline_note', 'baseline_failed', 'col_task', 'col_baseline', 'col_latest', 'col_change', 'set_baseline', 'is_baseline', 'clear_baseline',
  'col_follow', 'col_jump', 'col_hold', 'col_overall'].map((key) => [key, key])) };

async function withRuns(body, put = async () => ({ status: 200, body: { baseline_id: 2 } })) {
  const mount = h('div');
  const sent = [];
  const client = {
    get: async (path) => (path === '/api/id' ? { status: 200, body: HOP } : { status: 200, body }),
    put: async (path, value) => { sent.push({ path, value }); return put(path, value); },
    remove: async (path) => { sent.push({ path }); return { status: 200, body: { baseline_id: null } }; },
  };
  await start({ document: fakeDocument(mount), mount, client, words: { common: {}, page: baselinePage }, routes: { home: '/', login: '/login', eye_test: '/demo/' }, location: {} });
  await new Promise((done) => { setImmediate(done); });
  return { mount, sent };
}

test('the newest run is compared with the baseline task by task, with the not-a-medical-test line', async () => {
  const { mount } = await withRuns({ uid: 'hop', name: 'Grace Hopper', runs: RUNS, baseline_id: 1 });
  const text = mount.textContent;
  assert.match(text, /baseline_title/);
  // Follow 75 to 70, Jump 65 to 60, Hold 90 to 80, Overall 76 to 70
  assert.match(text, /col_follow7570-5col_jump6560-5col_hold9080-10col_overall7670-6/);
  assert.match(text, /baseline_note/);
});

test('with no baseline the card says how to set one, and each run has a Set as baseline button that saves it', async () => {
  const { mount, sent } = await withRuns({ uid: 'hop', name: 'Grace Hopper', runs: RUNS, baseline_id: null });
  assert.match(mount.textContent, /baseline_none/);
  const buttons = mount.querySelectorAll('[data-baseline]');
  assert.equal(buttons.length, 3);
  await buttons.find((button) => button.getAttribute('data-baseline') === '2').press();
  assert.deepEqual(sent, [{ path: '/api/odin/baseline', value: { id: 2 } }]);
  // Run 2 is now the baseline: the card compares the newest run with it, and its row can clear it
  assert.match(mount.textContent, /col_overall7870-8/);
  assert.equal(mount.querySelectorAll('[data-baseline]').length, 2);
});

test('when the newest run is the baseline the card says to run the demo again', async () => {
  const { mount } = await withRuns({ uid: 'hop', name: 'Grace Hopper', runs: RUNS, baseline_id: 3 });
  assert.match(mount.textContent, /baseline_same/);
});

test('a backend without baselines shows the runs as before, with no card and no buttons', async () => {
  const { mount } = await withRuns({ uid: 'hop', name: 'Grace Hopper', runs: RUNS });
  assert.doesNotMatch(mount.textContent, /baseline_/);
  assert.equal(mount.querySelectorAll('[data-baseline]').length, 0);
});

test('a baseline that could not be saved says so', async () => {
  const { mount } = await withRuns({ uid: 'hop', name: 'Grace Hopper', runs: RUNS, baseline_id: null }, async () => ({ status: 500, body: null }));
  await mount.querySelectorAll('[data-baseline]')[0].press();
  assert.match(mount.textContent, /baseline_failed/);
});
