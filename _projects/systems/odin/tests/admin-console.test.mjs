import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { SECTIONS, VIEWS, inboxCounts, sectionCount, start } from '../js/admin.js';
import { DEFAULT_FILTERS, MESSAGES_PATH, STATUSES, TOPICS, TRIAGE_PATH, inboxHasMessages, replyHref, toggled, triageUrl } from '../js/admin-messages.js';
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
  { id: 2, name: 'Grace Hopper', email: 'hop@example.com', message: 'Second message', created_at: '2026-12-02T10:00:00Z', status: 'new', handled_at: null, topic: 'pilot', note: null, handled_by: null },
  { id: 1, name: 'Ada Lovelace', email: 'ada@example.com', message: 'First message', created_at: '2026-12-01T10:00:00Z', status: 'handled', handled_at: '2026-12-01T11:00:00Z', topic: 'other', note: 'Called back', handled_by: 'zz_admin' },
];
// The triage request the Messages tab makes first, with no filters chosen
const TRIAGE_ALL = triageUrl(DEFAULT_FILTERS);
// A triage answer for these messages, counted the way the backend counts them
const triaged = (messages, shown = messages.filter((m) => m.status !== 'spam')) => ({ status: 200, body: {
  messages: shown,
  counts: Object.fromEntries(TOPICS.map((topic) => [topic, messages.filter((m) => m.topic === topic).length])),
  ...Object.fromEntries(STATUSES.map((status) => [`${status}_count`, messages.filter((m) => m.status === status).length])),
} });
const settled = () => new Promise((done) => { setImmediate(done); });

// The admin page with a fake backend. `routes` maps "METHOD path" to a function of the body that
// gives the answer; `calls` lists every request.
async function adminPage(routes) {
  const mount = h('div');
  const calls = [];
  const answer = (method) => async (path, body) => {
    calls.push({ method, path, body });
    const route = routes[`${method} ${path}`] ?? routes[`${method} ${path.split('?')[0]}`];
    return route ? route(body, path) : { status: 404, body: { message: 'not here' } };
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

test('the admin page has three sections, accounts, inbox and news, and opens on the accounts', async () => {
  const page = await adminPage(ACCOUNTS);
  assert.deepEqual(SECTIONS.map((section) => section.name), ['accounts', 'inbox', 'news']);
  assert.deepEqual(VIEWS, ['accounts', 'messages', 'feedback', 'pilots', 'updates', 'resources']);
  assert.ok(!VIEWS.includes('content'), 'the site content tab is still there');
  for (const section of SECTIONS) {
    const button = page.mount.querySelectorAll(`[data-section="${section.name}"]`)[0];
    assert.match(button.textContent, new RegExp(`nav_${section.name}`));
  }
  for (const view of VIEWS) {
    assert.equal(page.tab(view).getAttribute('role'), 'tab');
    assert.match(page.tab(view).textContent, new RegExp(`^tab_${view}`));
  }
  assert.equal(page.mount.querySelectorAll('[data-section="accounts"]')[0].getAttribute('aria-current'), 'true');
  assert.equal(page.tab('accounts').getAttribute('aria-selected'), 'true');
  assert.match(page.tab('accounts').getAttribute('class'), /\bocs__tabs-btn active\b/);
  // Accounts has one part, so no tabs show; the other sections' tabs are hidden
  assert.ok(page.mount.querySelectorAll('[role="tablist"]')[0].hidden);
  assert.ok(page.tab('messages').hidden && page.tab('updates').hidden);
  assert.ok(page.calls.some((call) => call.path === '/api/odin/admin'));
});

test('the inbox holds messages, feedback and pilot requests, each with its number, and news holds both news tabs', async () => {
  const page = await adminPage({ ...ACCOUNTS,
    [`GET ${MESSAGES_PATH}`]: () => ({ status: 200, body: { new_count: 2, handled_count: 1, messages: MESSAGES } }),
    'GET /api/odin/feedback': () => ({ status: 200, body: { limit: 50, total: 10, pages: [], notes: [] } }),
    'GET /api/odin/pilots': () => ({ status: 200, body: { requests: [], attention: [4] } }) });
  await page.mount.querySelectorAll('[data-section="inbox"]')[0].press();
  await settled();
  assert.equal(page.tab('messages').getAttribute('aria-selected'), 'true');
  assert.ok(!page.tab('messages').hidden && !page.tab('feedback').hidden && !page.tab('pilots').hidden);
  assert.ok(page.tab('accounts').hidden && page.tab('updates').hidden);
  assert.equal(page.mount.querySelectorAll('[role="tablist"]')[0].hidden, false);
  // The Messages tab says how many are new in its name
  assert.equal(page.tab('messages').textContent, 'Messages (2)');
  assert.match(page.tab('feedback').textContent, /10$/);
  assert.match(page.tab('pilots').textContent, /1$/);
  // The inbox's number is its new messages, votes and requests together
  assert.match(page.mount.querySelectorAll('[data-section="inbox"]')[0].textContent, /13$/);
  await page.mount.querySelectorAll('[data-section="news"]')[0].press();
  await settled();
  assert.equal(page.tab('updates').getAttribute('aria-selected'), 'true');
  assert.ok(!page.tab('resources').hidden && page.tab('messages').hidden);
});

test('a part the backend does not have gets no number, and the rest still count', () => {
  const counts = inboxCounts({ messages: { status: 200, body: { new_count: 3 } }, feedback: { status: 404, body: null }, pilots: { status: 0, body: null } });
  assert.deepEqual(counts, { messages: 3, feedback: null, pilots: null });
  assert.equal(sectionCount(SECTIONS[1], counts), 3);
  assert.equal(sectionCount(SECTIONS[1], { messages: null, feedback: null, pilots: null }), null);
});

test('the messages tab lists each message with its status, and the counts', async () => {
  const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_ALL}`]: () => triaged(MESSAGES) });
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
    [`GET ${TRIAGE_ALL}`]: () => triaged(messages),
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
    [`GET ${TRIAGE_ALL}`]: () => triaged(MESSAGES),
    [`PUT ${MESSAGES_PATH}`]: () => ({ status: 404, body: { message: 'No message has that number.' } }) });
  await page.open('messages');
  const button = page.button('mark_handled');
  await button.press();
  assert.match(page.mount.textContent, /No message has that number\./);
  assert.equal(button.disabled, false);
});

test('a visitor who is not signed in, or not an Admin, sees no message', async () => {
  for (const [status, words] of [[401, /sign_in_needed/], [403, /forbidden/], [0, /offline/]]) {
    const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_ALL}`]: () => ({ status, body: null }) });
    await page.open('messages');
    assert.match(page.mount.textContent, words);
    assert.doesNotMatch(page.mount.textContent, /Grace Hopper/);
  }
});

test('the filters build the triage request, with every value its own parameter', () => {
  assert.equal(triageUrl(DEFAULT_FILTERS), `${TRIAGE_PATH}?search=&topic=all&status=all`);
  assert.equal(triageUrl({ search: '  team  ', topic: 'pilot', status: 'new' }), `${TRIAGE_PATH}?search=team&topic=pilot&status=new`);
  // A search with & or spaces in it stays one value
  assert.equal(triageUrl({ search: 'a&b c' }), `${TRIAGE_PATH}?search=a%26b+c&topic=all&status=all`);
});

test('changing a filter or searching asks again, and keeps the other filters', async () => {
  const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_PATH}`]: () => triaged(MESSAGES) });
  await page.open('messages');
  const control = (name) => page.mount.querySelectorAll(`[name="${name}"]`)[0];
  const form = page.mount.querySelectorAll('[role="search"]')[0];
  assert.equal(form.tagName, 'FORM');
  // Each filter has a real label
  for (const name of ['search', 'topic', 'status']) {
    assert.ok(page.mount.querySelectorAll(`[for="${control(name).getAttribute('id')}"]`)[0], `${name} has no label`);
  }
  control('topic').value = 'pilot';
  await control('topic').change();
  await settled();
  assert.equal(page.calls.at(-1).path, triageUrl({ topic: 'pilot' }));
  // The page was built again with the topic still chosen
  assert.equal(control('topic').querySelectorAll('[value="pilot"]')[0].getAttribute('selected'), '');
  control('search').value = ' Grace ';
  control('topic').value = 'pilot';
  control('status').value = 'all';
  const event = await page.mount.querySelectorAll('[role="search"]')[0].submit();
  await settled();
  assert.equal(event.prevented, true);
  assert.equal(page.calls.at(-1).path, triageUrl({ search: 'Grace', topic: 'pilot' }));
  assert.equal(control('search').getAttribute('value'), 'Grace');
});

test('filters that match nothing say so, and Clear filters asks for everything again', async () => {
  const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_PATH}`]: (body, path) => triaged(MESSAGES, path === TRIAGE_ALL ? MESSAGES : []) });
  await page.open('messages');
  const control = (name) => page.mount.querySelectorAll(`[name="${name}"]`)[0];
  control('topic').value = 'visit';
  await control('topic').change();
  await settled();
  assert.match(page.mount.textContent, /no_matches/);
  assert.doesNotMatch(page.mount.textContent, /no_messages/);
  await page.button('clear_filters').press();
  await settled();
  assert.equal(page.calls.at(-1).path, TRIAGE_ALL);
  assert.equal(control('topic').querySelectorAll('[value="all"]')[0].getAttribute('selected'), '');
  assert.match(page.mount.textContent, /Grace Hopper/);
});

test('an inbox no one has written to says so, with no Clear filters', async () => {
  const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_ALL}`]: () => triaged([]) });
  await page.open('messages');
  assert.match(page.mount.textContent, /no_messages/);
  assert.equal(page.button('clear_filters'), undefined);
  assert.equal(inboxHasMessages({ new_count: 0, handled_count: 0, spam_count: 2 }), true);
  assert.equal(inboxHasMessages({ new_count: 0, handled_count: 0, spam_count: 0 }), false);
});

test('each card has its topic badge, and the tiles count each topic', async () => {
  const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_ALL}`]: () => triaged(MESSAGES) });
  await page.open('messages');
  const badges = page.mount.querySelectorAll('[data-topic]');
  assert.deepEqual(badges.map((badge) => [badge.getAttribute('class'), badge.textContent]), [['ocs__badge', 'pilot'], ['ocs__badge', 'other']]);
  const figures = page.mount.byTag('dl')[0].byTag('div').map((tile) => tile.textContent);
  assert.deepEqual(figures, ['messages_new1', 'messages_handled1', 'pilot1', 'visit0', 'press0', 'other1']);
  // Who handled a message, and its note, are shown
  assert.match(page.mount.textContent, /Handled by zz_admin/);
  assert.equal(page.mount.querySelectorAll('[id="odin-message-1-note"]')[0].textContent, 'Called back');
});

test('fixing a topic and saving a note send their own PUT bodies', async () => {
  const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_ALL}`]: () => triaged(MESSAGES),
    [`PUT ${MESSAGES_PATH}`]: (body) => ({ status: 200, body: { ...MESSAGES[0], ...body } }) });
  await page.open('messages');
  page.mount.querySelectorAll('[id="odin-message-2-topic"]')[0].value = 'press';
  await page.mount.querySelectorAll('[data-save-topic="2"]')[0].press();
  await settled();
  assert.deepEqual(page.calls.at(-2), { method: 'PUT', path: MESSAGES_PATH, body: { id: 2, topic: 'press' } });
  page.mount.querySelectorAll('[id="odin-message-2-note"]')[0].value = '  Sent a brochure ';
  await page.mount.querySelectorAll('[data-save-note="2"]')[0].press();
  await settled();
  assert.deepEqual(page.calls.at(-2), { method: 'PUT', path: MESSAGES_PATH, body: { id: 2, note: 'Sent a brochure' } });
});

test('a refused note says why in its card, and its button works again', async () => {
  const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_ALL}`]: () => triaged(MESSAGES),
    [`PUT ${MESSAGES_PATH}`]: () => ({ status: 400, body: { message: 'The message could not be updated.' } }) });
  await page.open('messages');
  const save = page.mount.querySelectorAll('[data-save-note="2"]')[0];
  await save.press();
  assert.match(page.mount.textContent, /The message could not be updated\./);
  assert.equal(save.disabled, false);
});

test('spam is hidden by default, Mark as spam sends spam, and a spam card offers Not spam', async () => {
  let messages = MESSAGES.map((message) => ({ ...message }));
  const page = await adminPage({ ...ACCOUNTS,
    [`GET ${TRIAGE_PATH}`]: (body, path) => triaged(messages, path.includes('status=spam')
      ? messages.filter((m) => m.status === 'spam') : messages.filter((m) => m.status !== 'spam')),
    [`PUT ${MESSAGES_PATH}`]: (body) => {
      messages = messages.map((message) => (message.id === body.id ? { ...message, ...body } : message));
      return { status: 200, body: messages.find((message) => message.id === body.id) };
    } });
  await page.open('messages');
  // The first request asks for every status, which the backend answers without spam
  assert.equal(page.calls.find((call) => call.path.startsWith(TRIAGE_PATH)).path, TRIAGE_ALL);
  await page.mount.querySelectorAll('[data-spam="2"]')[0].press();
  await settled();
  assert.deepEqual(page.calls.at(-2), { method: 'PUT', path: MESSAGES_PATH, body: { id: 2, status: 'spam' } });
  assert.doesNotMatch(page.mount.textContent, /Grace Hopper/);
  const status = page.mount.querySelectorAll('[name="status"]')[0];
  status.value = 'spam';
  await status.change();
  await settled();
  assert.match(page.mount.textContent, /Grace Hopper/);
  assert.match(page.mount.textContent, /status_spam/);
  const notSpam = page.mount.querySelectorAll('[data-spam="2"]')[0];
  assert.equal(notSpam.textContent, 'mark_not_spam');
  // A spam card has no Mark handled button
  assert.equal(page.mount.querySelectorAll('[data-message="2"]').length, 0);
  await notSpam.press();
  await settled();
  assert.deepEqual(page.calls.at(-2), { method: 'PUT', path: MESSAGES_PATH, body: { id: 2, status: 'new' } });
  // The spam filter is kept through the reload
  assert.equal(page.calls.at(-1).path, triageUrl({ status: 'spam' }));
});

test('the Messages tab\'s number follows the inbox after an action, and is left off at 0', async () => {
  let messages = MESSAGES.map((message) => ({ ...message }));
  const page = await adminPage({ ...ACCOUNTS,
    [`GET ${MESSAGES_PATH}`]: () => triaged(messages),
    [`GET ${TRIAGE_ALL}`]: () => triaged(messages),
    [`PUT ${MESSAGES_PATH}`]: (body) => {
      messages = messages.map((message) => (message.id === body.id ? { ...message, ...body } : message));
      return { status: 200, body: messages.find((message) => message.id === body.id) };
    } });
  await page.open('messages');
  assert.equal(page.tab('messages').textContent, 'Messages (1)');
  await page.button('mark_handled').press();
  await settled();
  assert.equal(page.tab('messages').textContent, 'tab_messages');
});

test('Reply by email opens a mail to the sender with the subject written', async () => {
  const page = await adminPage({ ...ACCOUNTS, [`GET ${TRIAGE_ALL}`]: () => triaged(MESSAGES) });
  await page.open('messages');
  const reply = page.mount.byTag('a').find((link) => link.textContent === 'reply');
  const subject = 'Re: your message to ODIN Diagnostics';
  assert.equal(replyHref(MESSAGES[0], { reply_subject: subject }), `mailto:hop@example.com?subject=${encodeURIComponent(subject)}`);
  assert.equal(reply.getAttribute('href'), 'mailto:hop@example.com?subject=reply_subject');
});

test('every word the Messages tab adds is in ui.yml', () => {
  const script = read('js/admin-messages.js');
  // The topics' names are a list of their own, one for each topic
  const names = ADMIN_WORDS.split(/^ {2}topic_names:$/m)[1].split(/^ {2}\S/m)[0];
  for (const topic of TOPICS) assert.match(names, new RegExp(`^ {4}${topic}: "`, 'm'), `${topic} has no name`);
  for (const [, key] of script.matchAll(/say\.([a-z_]+)/g)) if (key !== 'topic_names') assert.ok(Object.hasOwn(say, key), `${key} is not in ui.yml`);
  for (const value of [...STATUSES.map((s) => `status_${s}`), 'topic_unsorted', 'tab_messages_count']) {
    assert.ok(Object.hasOwn(say, value), `${value} is not in ui.yml`);
  }
});

test('the console\'s new parts use only ocs__ classes', () => {
  const scripts = ['js/admin-messages.js', 'js/admin-feedback.js', 'js/contact.js'].map(read).join('\n');
  // Every BEM-style class name in them (block__element) is an OCS one
  const named = [...new Set(scripts.match(/\b[a-z]+__[\w-]+/g))];
  assert.ok(named.includes('ocs__input') && named.includes('ocs__field'));
  for (const name of named) assert.match(name, /^ocs__/, `${name} is not an ocs__ class`);
  // The tabs, which admin.js builds, too
  assert.match(read('js/admin.js'), /'ocs__tabs-btn active text-blue-500 border-blue-500'/);
});
