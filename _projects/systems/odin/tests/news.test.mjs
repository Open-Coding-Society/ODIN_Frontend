import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { KINDS, UPDATES_PATH, longDay, split, start } from '../js/news.js';
import { fakeDocument, h } from './fake-dom.mjs';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');

// Each word is its own name, so a test can look for it
const WORDS = ['loading', 'offline', 'retry', 'pick_label', 'pick_all', 'pick_event', 'pick_press', 'pick_news', 'kind_event',
  'kind_press', 'kind_news', 'coming', 'earlier', 'open_link', 'nothing_yet', 'nothing_of_kind', 'failed'];
const say = Object.fromEntries(WORDS.map((key) => [key, key]));

const TODAY = '2026-12-10';
// In the backend's order for "all": coming first (soonest first), then earlier (newest first)
const ITEMS = [
  { id: 3, kind: 'press', title: 'Article C', day: '2026-12-12', link: 'https://example.com/c', summary: 'About C.' },
  { id: 4, kind: 'event', title: 'Event D', day: '2027-01-15', link: null, summary: null },
  { id: 2, kind: 'event', title: 'Event B', day: '2026-12-01', link: null, summary: null },
];

const settled = () => new Promise((done) => { setImmediate(done); });

// The page with a fake backend: `answers` maps a kind to its answer, and `calls` lists each path asked for.
async function newsPage(answers) {
  const mount = h('div');
  const calls = [];
  const client = { get: async (path) => { calls.push(path); return answers[path.split('kind=')[1]] ?? { status: 0, body: null }; } };
  start({ document: fakeDocument(mount), mount, client, words: { common: {}, page: say } });
  await settled();
  const tab = (kind) => mount.querySelectorAll(`[data-kind="${kind}"]`)[0];
  const pick = async (kind) => { await tab(kind).press(); await settled(); };
  return { mount, calls, tab, pick };
}

const ok = (updates) => ({ status: 200, body: { kind: 'all', today: TODAY, updates } });

test('split keeps the order and puts today\'s item with the coming ones', () => {
  const { coming, earlier } = split([...ITEMS, { id: 9, day: TODAY }], TODAY);
  assert.deepEqual(coming.map((item) => item.id), [3, 4, 9]);
  assert.deepEqual(earlier.map((item) => item.id), [2]);
  assert.deepEqual(split([], TODAY), { coming: [], earlier: [] });
});

test('a day is written out in full, and a broken one is left empty', () => {
  assert.equal(longDay('2027-01-15', 'en-US'), 'January 15, 2027');
  assert.equal(longDay('soon', 'en-US'), '');
});

test('the page opens on every kind, with a button for each kind', async () => {
  const page = await newsPage({ all: ok(ITEMS) });
  assert.deepEqual(page.calls, [`${UPDATES_PATH}?kind=all`]);
  for (const kind of KINDS) {
    assert.equal(page.tab(kind).getAttribute('role'), 'tab');
    assert.equal(page.tab(kind).textContent, `pick_${kind}`);
  }
  assert.equal(page.tab('all').getAttribute('aria-selected'), 'true');
  assert.equal(page.tab('event').getAttribute('aria-selected'), 'false');
});

test('items show under Coming up and Earlier, each with its kind, date and title', async () => {
  const page = await newsPage({ all: ok(ITEMS) });
  const headings = page.mount.byTag('h2').map((heading) => heading.textContent);
  assert.deepEqual(headings, ['coming', 'earlier']);
  assert.deepEqual(page.mount.byTag('h3').map((title) => title.textContent), ['Article C', 'Event D', 'Event B']);
  const first = page.mount.byTag('article')[0];
  assert.match(first.textContent, /kind_press/);
  assert.equal(first.byTag('time')[0].getAttribute('datetime'), '2026-12-12');
  assert.match(first.textContent, /About C\./);
});

test('an item\'s link opens only an https address, in a new tab', async () => {
  const unsafe = { id: 7, kind: 'news', title: 'Odd', day: TODAY, link: 'javascript:alert(1)', summary: null };
  const page = await newsPage({ all: ok([ITEMS[0], unsafe]) });
  const links = page.mount.byTag('a');
  assert.equal(links.length, 1);
  assert.equal(links[0].getAttribute('href'), 'https://example.com/c');
  assert.equal(links[0].getAttribute('rel'), 'noopener noreferrer');
  assert.equal(links[0].textContent, 'open_link');
});

test('picking a kind asks the backend for it and shows its items', async () => {
  const page = await newsPage({ all: ok(ITEMS), event: ok([ITEMS[1], ITEMS[2]]) });
  await page.pick('event');
  assert.equal(page.calls.at(-1), `${UPDATES_PATH}?kind=event`);
  assert.equal(page.tab('event').getAttribute('aria-selected'), 'true');
  assert.equal(page.tab('all').getAttribute('aria-selected'), 'false');
  assert.deepEqual(page.mount.byTag('h3').map((title) => title.textContent), ['Event D', 'Event B']);
});

test('a heading with no items under it is left out', async () => {
  const page = await newsPage({ all: ok([ITEMS[2]]) });
  assert.deepEqual(page.mount.byTag('h2').map((heading) => heading.textContent), ['earlier']);
});

test('with nothing posted the page says so, for every kind and for one kind', async () => {
  const page = await newsPage({ all: ok([]), press: ok([]) });
  assert.match(page.mount.textContent, /nothing_yet/);
  await page.pick('press');
  assert.match(page.mount.textContent, /nothing_of_kind/);
});

test('a failed or unreachable backend shows a line and a way to try again', async () => {
  const answers = { all: { status: 500, body: null } };
  const page = await newsPage(answers);
  assert.match(page.mount.textContent, /failed/);
  answers.all = ok(ITEMS);
  await page.mount.querySelectorAll('[type="button"]').find((button) => button.textContent === 'retry').press();
  await settled();
  assert.equal(page.mount.byTag('article').length, 3);

  const offline = await newsPage({});
  assert.match(offline.mount.textContent, /offline/);
});

test('a slow answer to an earlier pick does not replace the newer pick', async () => {
  let release;
  const slow = new Promise((done) => { release = done; });
  const mount = h('div');
  const client = { get: async (path) => { if (path.endsWith('=all')) await slow; return path.endsWith('=all') ? ok(ITEMS) : ok([ITEMS[1]]); } };
  start({ document: fakeDocument(mount), mount, client, words: { common: {}, page: say } });
  await mount.querySelectorAll('[data-kind="event"]')[0].press();
  await settled();
  release();
  await settled();
  assert.deepEqual(mount.byTag('h3').map((title) => title.textContent), ['Event D']);
});

test('an answer with no date for today counts as failed', async () => {
  const page = await newsPage({ all: { status: 200, body: { updates: ITEMS } } });
  assert.match(page.mount.textContent, /failed/);
});

test('the page file names the script and has a place for it', () => {
  const page = read('pages/news.md');
  assert.match(page, /^odin_app: news$/m);
  assert.match(page, /^permalink: \/news\/$/m);
  assert.match(page, /data-odin-app/);
});

test('the script uses only ocs__ classes and has every word it shows', () => {
  const script = read('js/news.js');
  for (const name of new Set(script.match(/\b[a-z]+__[\w-]+/g))) assert.match(name, /^ocs__/, `${name} is not an ocs__ class`);
  const words = read('data/ui.yml');
  const has = (section, key) => new RegExp(`^  ${key}: "`, 'm').test(words.split(new RegExp(`^${section}:$`, 'm'))[1].split(/^\S/m)[0]);
  const used = [...new Set([...script.matchAll(/\bsay\.([a-z_]+)/g)].map((match) => match[1]))];
  for (const key of [...used, ...KINDS.map((kind) => `pick_${kind}`), 'kind_event', 'kind_press', 'kind_news']) {
    assert.ok(has('news', key) || has('app', key), `ui.yml has no word for ${key}`);
  }
});
