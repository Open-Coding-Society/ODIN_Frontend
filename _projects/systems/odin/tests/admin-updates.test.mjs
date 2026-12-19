import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { FIELDS, formValues, showUpdates } from '../js/admin-updates.js';
import { UPDATES_PATH } from '../js/news.js';
import { fakeDocument, focus, h } from './fake-dom.mjs';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');

// The tab's words from the interface file, each set to its own name. Reading the file also proves
// each word the tab uses is there.
const ADMIN_WORDS = read('data/ui.yml').split(/^admin:$/m)[1].split(/^\S/m)[0];
const say = Object.fromEntries([...ADMIN_WORDS.matchAll(/^ {2}([a-z_]+): "/gm)].map(([, key]) => [key, key]));
for (const key of ['loading', 'retry', 'offline']) say[key] = key;

const ITEMS = [
  { id: 4, kind: 'event', title: 'Event D', day: '2027-01-15', link: null, summary: null },
  { id: 2, kind: 'event', title: 'Event B', day: '2026-12-01', link: null, summary: null },
];
const LIST = `GET ${UPDATES_PATH}?kind=all`;
const listed = (updates) => () => ({ status: 200, body: { kind: 'all', today: '2026-12-10', updates } });

// The tab with a fake backend. `routes` maps "METHOD path" to a function of the body that gives
// the answer; `calls` lists every request, and `refusals` every answer the page was asked about.
async function tab(routes) {
  const mount = h('div');
  const calls = [];
  const refusals = [];
  const answer = (method) => async (path, body) => {
    calls.push({ method, path, body });
    const route = routes[`${method} ${path}`];
    return route ? route(body) : { status: 404, body: { message: 'not here' } };
  };
  const client = { get: answer('GET'), post: answer('POST'), remove: answer('DELETE') };
  const refused = (given) => { refusals.push(given.status); return [0, 401, 403].includes(given.status); };
  await showUpdates({ document: fakeDocument(mount), mount, client, say, locale: 'en-US', refused });
  const form = () => mount.byTag('form')[0];
  const control = (key) => mount.querySelectorAll(`[name="${key}"]`)[0];
  const type = (values) => { for (const [key, value] of Object.entries(values)) control(key).value = value; };
  const removeButton = (id) => mount.querySelectorAll(`[data-update="${id}"]`)[0];
  const yesButton = (id) => mount.querySelectorAll(`[data-remove="${id}"]`)[0];
  return { mount, calls, refusals, form, control, type, removeButton, yesButton };
}

test('the form has a labelled field for each part of an item, held to the backend\'s limits', async () => {
  const page = await tab({ [LIST]: listed([]) });
  for (const { key, max, required } of FIELDS) {
    const input = page.control(key);
    assert.ok(input, `no field for ${key}`);
    assert.equal(input.getAttribute('required'), required ? '' : null);
    assert.equal(input.getAttribute('maxlength'), max ? String(max) : null);
    assert.ok(page.mount.querySelectorAll(`[for="${input.getAttribute('id')}"]`)[0], `no label for ${key}`);
  }
  assert.deepEqual(page.control('kind').byTag('option').map((option) => option.getAttribute('value')), ['event', 'press', 'news']);
  assert.equal(page.control('day').getAttribute('type'), 'date');
  assert.match(page.mount.textContent, /no_updates/);
});

test('what was typed is sent with the spaces around it taken off', () => {
  const controls = Object.fromEntries(FIELDS.map(({ key }) => [key, { value: ` ${key} ` }]));
  assert.deepEqual(formValues(controls), { kind: 'kind', title: 'title', day: 'day', link: 'link', summary: 'summary' });
});

test('posting an item sends it, then lists the items again and says it was posted', async () => {
  const saved = [];
  const page = await tab({
    [LIST]: () => listed(saved)(),
    [`POST ${UPDATES_PATH}`]: (body) => { saved.push({ id: 1, ...body, link: null, summary: null }); return { status: 201, body: saved[0] }; },
  });
  page.type({ kind: 'press', title: ' An article ', day: '2026-12-12', link: '', summary: '' });
  const event = await page.form().submit();
  assert.equal(event.prevented, true);
  assert.deepEqual(page.calls[1], { method: 'POST', path: UPDATES_PATH,
    body: { kind: 'press', title: 'An article', day: '2026-12-12', link: '', summary: '' } });
  assert.equal(page.calls[2].path, `${UPDATES_PATH}?kind=all`);
  assert.match(page.mount.textContent, /posted/);
  assert.deepEqual(page.mount.byTag('h3').map((title) => title.textContent), ['An article']);
});

test('a refused item keeps what was typed and shows the reason beside each field', async () => {
  const page = await tab({
    [LIST]: listed([]),
    [`POST ${UPDATES_PATH}`]: () => ({ status: 400, body: { message: 'Check the notes.', errors: { day: 'must be a date', link: 'must be a full https link' } } }),
  });
  page.type({ title: 'A talk', day: 'soon', link: 'example.com' });
  await page.form().submit();
  assert.match(page.mount.textContent, /Check the notes\./);
  assert.equal(page.control('day').getAttribute('aria-invalid'), 'true');
  assert.equal(page.control('link').getAttribute('aria-invalid'), 'true');
  assert.equal(page.control('title').getAttribute('aria-invalid'), null);
  assert.match(page.mount.textContent, /label_day must be a date\./);
  assert.equal(page.control('title').value, 'A talk');
});

test('each posted item has a Remove button that asks first, then removes it', async () => {
  let items = [...ITEMS];
  const page = await tab({
    [LIST]: () => listed(items)(),
    [`DELETE ${UPDATES_PATH}/4`]: () => { items = items.filter((item) => item.id !== 4); return { status: 200, body: { id: 4 } }; },
  });
  assert.deepEqual(page.mount.byTag('h3').map((title) => title.textContent), ['Event D', 'Event B']);
  await page.removeButton(4).press();
  // Cancel now sits where Remove was, so a double press removes nothing
  const row = page.yesButton(4) && page.mount.byTag('article')[0].byTag('button');
  assert.deepEqual(row.map((button) => button.textContent), ['remove_cancel', 'remove_yes']);
  assert.equal(focus.element, row[0]);
  await row[0].press();
  assert.equal(page.calls.length, 1, 'asking and cancelling must not remove anything');
  assert.equal(page.removeButton(4).textContent, 'remove_update');
  await page.removeButton(4).press();
  await page.yesButton(4).press();
  assert.deepEqual(page.calls[1], { method: 'DELETE', path: `${UPDATES_PATH}/4`, body: undefined });
  assert.deepEqual(page.mount.byTag('h3').map((title) => title.textContent), ['Event B']);
  assert.match(page.mount.textContent, /removed/);
  assert.equal(focus.element.getAttribute('role'), 'status');
});

test('a remove that fails says so and leaves the item', async () => {
  const page = await tab({ [LIST]: listed(ITEMS), [`DELETE ${UPDATES_PATH}/2`]: () => ({ status: 500, body: null }) });
  await page.removeButton(2).press();
  await page.yesButton(2).press();
  assert.match(page.mount.textContent, /remove_failed/);
  assert.equal(page.mount.byTag('article').length, 2);
  assert.equal(page.yesButton(2).disabled, false);
});

test('with no connection a post keeps the form and what was typed', async () => {
  const page = await tab({ [LIST]: listed([]), [`POST ${UPDATES_PATH}`]: () => ({ status: 0, body: null }) });
  page.type({ title: 'A talk', day: '2026-12-12' });
  await page.form().submit();
  assert.match(page.mount.textContent, /offline/);
  assert.equal(page.control('title').value, 'A talk');
  assert.deepEqual(page.refusals, [200], 'the page must not swap the form for its offline box');
});

test('an answer that comes after another tab was opened draws nothing', async () => {
  const mount = h('div');
  let shown = true;
  const client = { get: async () => { shown = false; return listed(ITEMS)(); } };
  await showUpdates({ document: fakeDocument(mount), mount, client, say, refused: () => false, isShown: () => shown });
  assert.equal(mount.byTag('form').length, 0);
});

test('a visitor who is not an Admin, and a list that fails, each get the page\'s own message', async () => {
  const failed = await tab({ [LIST]: () => ({ status: 500, body: null }) });
  assert.match(failed.mount.textContent, /updates_failed/);
  const signedOut = await tab({ [LIST]: listed([]), [`POST ${UPDATES_PATH}`]: () => ({ status: 401, body: null }) });
  signedOut.type({ title: 'A talk', day: '2026-12-12' });
  await signedOut.form().submit();
  assert.deepEqual(signedOut.refusals, [200, 401]);
});

test('the items are cards side by side, coming ones then past ones, with their numbers and no second date badge', async () => {
  const page = await tab({ [LIST]: listed(ITEMS) });
  // Event D (Jan 15) is coming and Event B (Dec 1) is past, as of the backend's today, Dec 10
  assert.deepEqual(page.mount.byTag('h2').map((title) => title.textContent).slice(1), ['updates_coming_title', 'updates_past_title']);
  assert.equal(page.mount.querySelectorAll('[class="ocs__card-grid"]').length, 2);
  assert.equal(page.mount.querySelectorAll('[class="ocs__stats"]').length, 1);
  assert.equal(page.mount.querySelectorAll('[class="ocs__badge"]').length, 0);
  assert.deepEqual(page.mount.byTag('time').map((time) => time.getAttribute('datetime')), ['2027-01-15', '2026-12-01']);
});

test('every word the tab shows is in the interface file', () => {
  const words = read('data/ui.yml');
  const has = (section, key) => new RegExp(`^  ${key}: "`, 'm').test(words.split(new RegExp(`^${section}:$`, 'm'))[1].split(/^\S/m)[0]);
  const used = [...new Set([...read('js/admin-updates.js').matchAll(/\bsay\.([a-z_]+)/g)].map((match) => match[1]))];
  assert.ok(used.length > 10);
  for (const key of [...used, ...FIELDS.map(({ key: name }) => `label_${name}`), 'kind_event', 'kind_press', 'kind_news']) {
    assert.ok(has('admin', key) || has('app', key), `ui.yml has no word for ${key}`);
  }
});

test('the tab uses only ocs__ classes', () => {
  for (const name of new Set(read('js/admin-updates.js').match(/\b[a-z]+__[\w-]+/g))) assert.match(name, /^ocs__/, `${name} is not an ocs__ class`);
});
