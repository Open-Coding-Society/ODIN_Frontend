import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { VIEWS, start } from '../js/admin.js';
import { MESSAGES_PATH, toggled } from '../js/admin-messages.js';
import { SITE_FIELDS, changedItems, changes } from '../js/admin-content.js';
import { fakeDocument, h } from './fake-dom.mjs';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');

// The admin page's words from the interface file, each set to its own name so a test can look for
// it. A word with {placeholders} keeps them. Reading the file also proves each word the page uses is there.
const ADMIN_WORDS = read('data/ui.yml').split(/^admin:$/m)[1].split(/^\S/m)[0];
const say = Object.fromEntries([...ADMIN_WORDS.matchAll(/^ {2}([a-z_]+): "(.*)"$/gm)].map(([, key, value]) =>
  [key, /\{[a-z_]+\}/.test(value) ? value : key]));
for (const key of ['sign_in', 'offline', 'retry', 'loading']) say[key] = key;

const MESSAGES = [
  { id: 2, name: 'Grace Hopper', email: 'hop@example.com', message: 'Second message', created_at: '2026-12-02T10:00:00Z', status: 'new', handled_at: null },
  { id: 1, name: 'Ada Lovelace', email: 'ada@example.com', message: 'First message', created_at: '2026-12-01T10:00:00Z', status: 'handled', handled_at: '2026-12-01T11:00:00Z' },
];
const SITE = Object.fromEntries(SITE_FIELDS.map(({ key }) => [key, `saved ${key}`]));
const PAGES = [{ name: 'home', title: 'Home', description: 'The home page', menu: 'Home' },
  { name: 'about', title: 'About', description: null, menu: 'About' }];
const HOME = { page: 'home', title: 'Home', description: 'The home page', sections: [
  { name: 'start', kicker: null, title: 'Start title', text: 'Start text', action: null, image: null, image_alt: null, image_link: null, items: [] },
  { name: 'facts', kicker: null, title: 'Facts', text: null, action: null, image: null, image_alt: null, image_link: null,
    items: [{ title: 'One', text: 'First fact' }, { title: 'Two', text: 'Second fact' }] },
] };

const settled = () => new Promise((done) => { setImmediate(done); });

// The admin page with a fake backend. `routes` maps "METHOD path" to a function of the body that
// gives the answer; `calls` lists every request.
async function adminPage(routes) {
  const mount = h('div');
  const calls = [];
  const answer = (method) => async (path, body) => {
    calls.push({ method, path, body });
    const route = routes[`${method} ${path}`];
    return route ? route(body) : { status: 404, body: { message: 'not here' } };
  };
  const client = { get: answer('GET'), post: answer('POST'), put: answer('PUT') };
  start({ document: fakeDocument(mount), mount, client, words: { common: {}, page: say }, routes: { login: '/login' } });
  await settled();
  const tab = (view) => mount.querySelectorAll(`[data-view="${view}"]`)[0];
  const buttons = () => mount.querySelectorAll('[type="button"]');
  const button = (text) => buttons().find((found) => found.textContent === text);
  const open = async (view) => { await tab(view).press(); await settled(); };
  return { mount, calls, tab, button, buttons, open };
}

const ACCOUNTS = { 'GET /api/odin/admin': () => ({ status: 200, body: { account_count: 0, active_count: 0, run_count: 0,
  signups: { total: 0, last_7_days: 0, by_day: [], latest: [] }, accounts: [] } }) };

test('the admin page has a tab for each view, and opens on the accounts', async () => {
  const page = await adminPage(ACCOUNTS);
  assert.deepEqual(VIEWS, ['accounts', 'messages', 'content', 'pilots', 'updates']);
  for (const view of VIEWS) {
    assert.equal(page.tab(view).getAttribute('role'), 'tab');
    assert.equal(page.tab(view).textContent, `tab_${view}`);
  }
  assert.equal(page.tab('accounts').getAttribute('aria-selected'), 'true');
  assert.match(page.tab('accounts').getAttribute('class'), /\bocs__tabs-btn active\b/);
  assert.equal(page.tab('messages').getAttribute('aria-selected'), 'false');
  assert.deepEqual(page.calls.map((call) => call.path), ['/api/odin/admin']);
});

test('the messages tab lists each message with its status, and the counts', async () => {
  const page = await adminPage({ ...ACCOUNTS,
    [`GET ${MESSAGES_PATH}`]: () => ({ status: 200, body: { new_count: 1, handled_count: 1, messages: MESSAGES } }) });
  await page.open('messages');
  assert.equal(page.tab('messages').getAttribute('aria-selected'), 'true');
  const text = page.mount.textContent;
  assert.ok(text.indexOf('Grace Hopper') < text.indexOf('Ada Lovelace'), 'newest first, as the backend sends them');
  assert.match(text, /Second message/);
  assert.match(text, /status_new/);
  assert.match(text, /status_handled/);
  assert.ok(page.mount.querySelectorAll('[href="mailto:hop@example.com"]').length === 1);
  assert.ok(page.button('mark_handled') && page.button('mark_new'));
});

test('marking a message sends the other status and shows the list again with it', async () => {
  let messages = MESSAGES.map((message) => ({ ...message }));
  const page = await adminPage({ ...ACCOUNTS,
    [`GET ${MESSAGES_PATH}`]: () => ({ status: 200, body: { new_count: messages.filter((m) => m.status === 'new').length,
      handled_count: messages.filter((m) => m.status === 'handled').length, messages } }),
    [`PUT ${MESSAGES_PATH}`]: (body) => {
      messages = messages.map((message) => (message.id === body.id ? { ...message, status: body.status } : message));
      return { status: 200, body: messages.find((message) => message.id === body.id) };
    } });
  await page.open('messages');
  await page.button('mark_handled').press();
  await settled();
  assert.deepEqual(page.calls.at(-2), { method: 'PUT', path: MESSAGES_PATH, body: { id: 2, status: 'handled' } });
  assert.equal(page.buttons().filter((button) => button.textContent === 'mark_new').length, 2);
  assert.equal(toggled('handled'), 'new');
  assert.equal(toggled('new'), 'handled');
});

test('a message that cannot be marked says why, and its button works again', async () => {
  const page = await adminPage({ ...ACCOUNTS,
    [`GET ${MESSAGES_PATH}`]: () => ({ status: 200, body: { new_count: 1, handled_count: 1, messages: MESSAGES } }),
    [`PUT ${MESSAGES_PATH}`]: () => ({ status: 404, body: { message: 'No message has that number.' } }) });
  await page.open('messages');
  const button = page.button('mark_handled');
  await button.press();
  assert.match(page.mount.textContent, /No message has that number\./);
  assert.equal(button.disabled, false);
});

test('a visitor who is not signed in, or not an Admin, sees no message', async () => {
  for (const [status, words] of [[401, /sign_in_needed/], [403, /forbidden/], [0, /offline/]]) {
    const page = await adminPage({ ...ACCOUNTS, [`GET ${MESSAGES_PATH}`]: () => ({ status, body: null }) });
    await page.open('messages');
    assert.match(page.mount.textContent, words);
    assert.doesNotMatch(page.mount.textContent, /Grace Hopper/);
  }
});

test('a form sends only what changed, and an emptied field as null', () => {
  assert.deepEqual(changes({ title: 'A', menu: 'B', description: null }, { title: 'A', menu: '  ', description: ' New ' }),
    { menu: null, description: 'New' });
  assert.deepEqual(changes({ title: 'A' }, { title: 'A' }), {});
  assert.equal(changedItems([{ title: 'One', text: 'x' }], [{ title: ' One ', text: 'x' }]), null);
  assert.deepEqual(changedItems([{ title: 'One', text: 'x' }], [{ title: 'One', text: 'y' }]), [{ title: 'One', text: 'y' }]);
});

const CONTENT = { ...ACCOUNTS,
  'GET /api/odin/site': () => ({ status: 200, body: SITE }),
  'GET /api/odin/pages': () => ({ status: 200, body: { pages: PAGES } }),
  'GET /api/odin/page?name=home': () => ({ status: 200, body: HOME }) };

test('the content tab shows the site basics, and the first page with a form for each section', async () => {
  const page = await adminPage(CONTENT);
  await page.open('content');
  const forms = page.mount.byTag('form');
  // The site basics, the page's own details, and one per section
  assert.equal(forms.length, 2 + HOME.sections.length);
  assert.equal(page.mount.querySelectorAll('[id="odin-edit-site-tagline"]')[0].value, 'saved tagline');
  assert.equal(page.mount.querySelectorAll('[id="odin-edit-page-home-title"]')[0].value, 'Home');
  assert.match(page.mount.textContent, /Section: facts/);
  assert.equal(page.mount.querySelectorAll('[id="odin-edit-section-home-facts-item1-text"]')[0].value, 'Second fact');
  assert.equal(page.mount.byTag('option').length, PAGES.length);
});

test('saving a form sends the changed fields with PUT and says it was saved', async () => {
  const page = await adminPage({ ...CONTENT,
    'PUT /api/odin/site': (body) => ({ status: 200, body: { ...SITE, ...body } }),
    'PUT /api/odin/section?page=home&name=facts': (body) => ({ status: 200, body: { ...HOME.sections[1], ...body } }) });
  await page.open('content');
  page.mount.querySelectorAll('[id="odin-edit-site-tagline"]')[0].value = 'A new tagline';
  const [siteForm, , , factsForm] = page.mount.byTag('form');
  await siteForm.submit();
  assert.deepEqual(page.calls.at(-1), { method: 'PUT', path: '/api/odin/site', body: { tagline: 'A new tagline' } });
  const status = () => siteForm.querySelectorAll('[role="status"]')[0].textContent;
  assert.equal(status(), 'saved');
  await siteForm.submit();
  assert.equal(status(), 'nothing_changed', 'a second save with no change sends nothing');
  assert.equal(page.calls.filter((call) => call.method === 'PUT').length, 1);

  page.mount.querySelectorAll('[id="odin-edit-section-home-facts-item0-title"]')[0].value = 'Uno';
  page.mount.querySelectorAll('[id="odin-edit-section-home-facts-title"]')[0].value = '';
  await factsForm.submit();
  assert.deepEqual(page.calls.at(-1).body, { title: null, items: [{ title: 'Uno', text: 'First fact' }, { title: 'Two', text: 'Second fact' }] });
});

test('a refused save shows the backend\'s reason beside the field and keeps what was typed', async () => {
  const page = await adminPage({ ...CONTENT,
    'PUT /api/odin/site': () => ({ status: 400, body: { message: 'The site basics could not be saved. Nothing was changed.', errors: { phone: 'must not be blank' } } }) });
  await page.open('content');
  const phone = page.mount.querySelectorAll('[id="odin-edit-site-phone"]')[0];
  phone.value = ' ';
  const [siteForm] = page.mount.byTag('form');
  await siteForm.submit();
  assert.match(siteForm.textContent, /Nothing was changed\./);
  assert.equal(phone.getAttribute('aria-invalid'), 'true');
  assert.match(siteForm.textContent, /field_phone must not be blank\./);
  assert.equal(phone.value, ' ');
});

test('a save after the login ran out asks the Admin to sign in again', async () => {
  const page = await adminPage({ ...CONTENT, 'PUT /api/odin/site': () => ({ status: 401, body: null }) });
  await page.open('content');
  page.mount.querySelectorAll('[id="odin-edit-site-tagline"]')[0].value = 'x';
  await page.mount.byTag('form')[0].submit();
  assert.match(page.mount.textContent, /sign_in_needed/);
  assert.equal(page.mount.querySelectorAll('[href="/login"]').length, 1);
});

test('the console\'s new parts use only ocs__ classes', () => {
  const scripts = ['js/admin-messages.js', 'js/admin-content.js', 'js/contact.js'].map(read).join('\n');
  // Every BEM-style class name in them (block__element) is an OCS one
  const named = [...new Set(scripts.match(/\b[a-z]+__[\w-]+/g))];
  assert.ok(named.includes('ocs__input') && named.includes('ocs__field'));
  for (const name of named) assert.match(name, /^ocs__/, `${name} is not an ocs__ class`);
  // The tabs, which admin.js builds, too
  assert.match(read('js/admin.js'), /'ocs__tabs-btn active text-blue-500 border-blue-500'/);
});
