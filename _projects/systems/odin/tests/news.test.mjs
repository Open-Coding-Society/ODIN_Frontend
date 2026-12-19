import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { KINDS, RSVPS_PATH, TABS, UPDATES_PATH, calendarFile, nextDay, upcomingEvent, VR, VR_PREVIEW, byDay, dateBadge, firstTab, isoDay, longDay, monthWeeks, split, start, stepMonth } from '../js/news.js';
import { RESOURCES_PATH } from '../js/vr-news.js';
import { fakeDocument, focus, h } from './fake-dom.mjs';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');

// Each word is its own name, so a test can look for it
const WORDS = ['pick_vr', 'vr_title', 'vr_preview_title', 'vr_see_all', 'vr_nothing_yet', 'vr_failed', 'source_before', 'source_after',
  'latest', 'read_article', 'more_title', 'loading', 'offline', 'retry', 'pick_label', 'pick_all', 'pick_event', 'pick_press', 'pick_news', 'kind_event',
  'kind_press', 'kind_news', 'coming', 'earlier', 'open_link', 'nothing_yet', 'nothing_of_kind', 'failed', 'prev_month', 'prev_short', 'this_month', 'next_month', 'next_short', 'pick_day', 'today_mark'];
const say = Object.fromEntries([...WORDS, 'add_calendar', 'going', 'going_yes', 'going_failed'].map((key) => [key, key]));
say.going_one = 'one going';
say.going_many = '{n} going';
say.day_one = '{day}: 1';
say.day_many = '{day}: {n}';
say.latest_from = 'latest from {source}';

const TODAY = '2026-12-10';
// In the backend's order for "all": coming first (soonest first), then earlier (newest first)
const ITEMS = [
  { id: 3, kind: 'press', title: 'Article C', day: '2026-12-12', link: 'https://example.com/c', summary: 'About C.' },
  { id: 4, kind: 'event', title: 'Event D', day: '2027-01-15', link: null, summary: null },
  { id: 2, kind: 'event', title: 'Event B', day: '2026-12-01', link: null, summary: null },
];

const settled = () => new Promise((done) => { setImmediate(done); });

// The page with a fake backend: `answers` maps a kind to its answer, and `vr` to the VR headlines'
// answer. `calls` lists each path asked for of ODIN's items, and `vrCalls` counts the headlines' loads.
async function newsPage(answers, { search } = {}) {
  const mount = h('div');
  const calls = [];
  let vrCalls = 0;
  const sent = [];
  // Who is going: answers.rsvps maps a path to its answer. With none, the backend has no RSVPs.
  const going = async (method, path) => { sent.push({ method, path }); return answers.rsvps?.[`${method} ${path}`] ?? { status: 404, body: null }; };
  const client = { put: (path) => going('PUT', path), remove: (path) => going('DELETE', path), get: async (path) => {
    if (path.startsWith(RSVPS_PATH)) return answers.rsvps?.[path] ?? { status: 404, body: null };
    if (path === RESOURCES_PATH) { vrCalls += 1; return answers.vr ?? { status: 0, body: null }; }
    calls.push(path);
    return answers[path.split('kind=')[1]] ?? { status: 0, body: null };
  } };
  const document = fakeDocument(mount);
  if (search !== undefined) document.defaultView = { location: { search } };
  start({ document, mount, client, words: { common: {}, page: say } });
  await settled();
  const tab = (kind) => mount.querySelectorAll(`[data-kind="${kind}"]`)[0];
  const pick = async (kind) => { await tab(kind).press(); await settled(); };
  return { mount, calls, tab, pick, vrCalls: () => vrCalls, sent };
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
  // The first heading is the calendar's month; the list's headings follow it
  const headings = page.mount.byTag('h2').map((heading) => heading.textContent);
  assert.deepEqual(headings.slice(1), ['coming', 'earlier']);
  assert.deepEqual(page.mount.byTag('h3').map((title) => title.textContent), ['Article C', 'Event D', 'Event B']);
  const first = page.mount.byTag('article')[0];
  assert.equal(first.byTag('svg')[0].getAttribute('aria-hidden'), 'true');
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
  assert.deepEqual(page.mount.byTag('h2').map((heading) => heading.textContent).slice(1), ['earlier']);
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

test('a month is rows of seven days, Sunday first, with blanks before the 1st and after the last day', () => {
  const december = monthWeeks(2026, 11);
  assert.equal(december.length, 5);
  for (const week of december) assert.equal(week.length, 7);
  assert.deepEqual(december[0], [null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  assert.deepEqual(december[4], ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null]);
  // February 2026 starts on a Sunday and has 28 days: four full rows and no blanks
  assert.deepEqual(monthWeeks(2026, 1).flat().filter((day) => day === null), []);
  assert.equal(monthWeeks(2028, 1).flat().filter(Boolean).length, 29);
  assert.equal(isoDay(2027, 0, 5), '2027-01-05');
});

test('items are grouped by day, and the month steps over a year end both ways', () => {
  const days = byDay([...ITEMS, { id: 9, day: '2026-12-12' }]);
  assert.deepEqual(Object.keys(days).sort(), ['2026-12-01', '2026-12-12', '2027-01-15']);
  assert.deepEqual(days['2026-12-12'].map((item) => item.id), [3, 9]);
  assert.deepEqual(stepMonth({ year: 2026, month: 11 }, 1), { year: 2027, month: 0 });
  assert.deepEqual(stepMonth({ year: 2027, month: 0 }, -1), { year: 2026, month: 11 });
});

// The calendar's day buttons, by the number they show
const dayButtons = (page) => page.mount.byTag('td').map((cell) => cell.byTag('button')[0]).filter(Boolean);

test('the calendar opens on today\'s month, marks today and makes a button of each day with an item', async () => {
  const page = await newsPage({ all: ok(ITEMS) });
  const cells = page.mount.byTag('td');
  assert.equal(cells.length, 35);
  assert.equal(page.mount.byTag('th').length, 7);
  const today = cells.filter((cell) => cell.getAttribute('aria-current') === 'date');
  assert.deepEqual(today.map((cell) => cell.textContent), ['10']);
  assert.deepEqual(dayButtons(page).map((button) => button.textContent), ['1', '12']);
  assert.match(dayButtons(page)[1].getAttribute('aria-label'), /: 1$/);
  assert.match(page.mount.textContent, /pick_day/);
  // Today with an item: the button itself says so
  const busy = await newsPage({ all: ok([{ ...ITEMS[0], day: TODAY }]) });
  assert.equal(dayButtons(busy)[0].getAttribute('aria-current'), 'date');
  assert.match(dayButtons(busy)[0].getAttribute('aria-label'), /^today_mark, /);
});

test('picking a day shows its items under the calendar, and picking it again hides them', async () => {
  const page = await newsPage({ all: ok(ITEMS) });
  await dayButtons(page)[1].press();
  assert.equal(dayButtons(page)[1].getAttribute('aria-pressed'), 'true');
  const frame = page.mount.byTag('section')[0];
  const status = frame.querySelectorAll('[role="status"]')[0];
  assert.match(status.textContent, /: 1$/);
  assert.deepEqual(frame.byTag('article').map((item) => item.byTag('h3')[0].textContent), ['Article C']);
  // The keyboard stays on the day that was pressed, and the same item's two titles have two ids
  assert.equal(focus.element, dayButtons(page)[1]);
  const ids = page.mount.byTag('h3').map((title) => title.getAttribute('id'));
  assert.equal(new Set(ids).size, ids.length);
  await dayButtons(page)[1].press();
  assert.equal(dayButtons(page)[1].getAttribute('aria-pressed'), 'false');
  assert.equal(frame.byTag('article').length, 0);
  assert.equal(frame.querySelectorAll('[role="status"]')[0], status);
  assert.equal(status.textContent, 'pick_day');
});

test('the month buttons move the calendar, and This month brings it back', async () => {
  const page = await newsPage({ all: ok(ITEMS) });
  const [earlier, back, later] = ['prev_month', 'this_month', 'next_month']
    .map((word) => () => page.mount.byTag('button').filter((button) => button.getAttribute('aria-label') === word)[0]);
  assert.equal(earlier().textContent, 'prev_short');
  assert.equal(later().textContent, 'next_short');
  await later().press();
  assert.deepEqual(dayButtons(page).map((button) => button.textContent), ['15']);
  assert.equal(page.mount.byTag('td').filter((cell) => cell.getAttribute('aria-current') === 'date').length, 0);
  await later().press();
  assert.deepEqual(dayButtons(page), []);
  await back().press();
  assert.deepEqual(dayButtons(page).map((button) => button.textContent), ['1', '12']);
  await earlier().press();
  assert.deepEqual(dayButtons(page), []);
  assert.deepEqual(page.calls, [`${UPDATES_PATH}?kind=all`]);
});

test('the calendar follows the picked kind, keeps its month, and goes away when the load fails', async () => {
  const page = await newsPage({ all: ok(ITEMS), event: ok([ITEMS[1], ITEMS[2]]) });
  const later = page.mount.byTag('button').filter((button) => button.getAttribute('aria-label') === 'next_month')[0];
  await later.press();
  await dayButtons(page)[0].press();
  await page.pick('event');
  // Still January, with the event's day, and no day picked any more
  assert.deepEqual(dayButtons(page).map((button) => button.textContent), ['15']);
  assert.equal(dayButtons(page)[0].getAttribute('aria-pressed'), 'false');
  await page.pick('press');
  assert.equal(page.mount.byTag('td').length, 0);
  await page.pick('event');
  assert.deepEqual(dayButtons(page).map((button) => button.textContent), ['15']);
});

test('a date for today that is not a full date counts as failed', async () => {
  for (const today of ['', 'soon', '2026-12']) {
    const page = await newsPage({ all: { status: 200, body: { today, updates: ITEMS } } });
    assert.match(page.mount.textContent, /failed/);
    assert.equal(page.mount.byTag('td').length, 0);
  }
});

test('the page file names the script and has a place for it', () => {
  const page = read('pages/news.md');
  assert.match(page, /^odin_app: news$/m);
  assert.match(page, /^permalink: \/news\/$/m);
  assert.match(page, /data-odin-app/);
  assert.match(page, /class="odin__news"/);
});

test('the script uses only ocs__ classes and has every word it shows', () => {
  const script = read('js/news.js');
  for (const name of new Set(script.match(/\b[a-z]+__[\w-]+/g))) assert.match(name, /^ocs__/, `${name} is not an ocs__ class`);
  const words = read('data/ui.yml');
  const has = (section, key) => new RegExp(`^  ${key}: "`, 'm').test(words.split(new RegExp(`^${section}:$`, 'm'))[1].split(/^\S/m)[0]);
  const used = [...new Set([...script.matchAll(/\bsay\.([a-z_]+)/g)].map((match) => match[1]))];
  for (const key of [...used, ...TABS.map((kind) => `pick_${kind}`), 'kind_event', 'kind_press', 'kind_news']) {
    assert.ok(has('news', key) || has('app', key), `ui.yml has no word for ${key}`);
  }
});

// Runs an element's listeners for one kind of event, as a browser would on hover or focus
const fire = (element, type) => (element.listeners[type] ?? []).forEach((listener) => listener());
const listCards = (page) => page.mount.querySelectorAll('[role="tabpanel"]')[0].byTag('article');

test('the calendar and the list sit side by side, the calendar first', async () => {
  const page = await newsPage({ all: ok(ITEMS) });
  const [board] = page.mount.querySelectorAll('[class="ocs__split"]');
  assert.ok(board, 'the calendar and the list are not in one split');
  assert.equal(board.children.length, 2);
  assert.equal(board.children[0].byTag('table').length, 1, 'the calendar is not on the left');
  assert.equal(board.children[1].getAttribute('role'), 'tabpanel', 'the list is not on the right');
});

test('each item in the list starts with a calendar badge: the month, then the day as a number', async () => {
  const page = await newsPage({ all: ok(ITEMS) });
  for (const card of listCards(page)) {
    const [badge] = card.children;
    assert.equal(badge.getAttribute('class'), 'ocs__badge');
    assert.equal(badge.getAttribute('aria-hidden'), 'true', 'the badge is read out twice');
    const day = card.getAttribute('data-day');
    assert.equal(badge.children[1].textContent, String(Number(day.slice(8))));
    assert.ok(badge.children[0].textContent.length > 0, 'the badge has no month');
    // The full date is still written for a screen reader
    assert.equal(card.byTag('time')[0].getAttribute('datetime'), day);
  }
  assert.equal(dateBadge({ createElement: (name) => h(name) }, 'not a day'), null);
});

test('pointing at a marked day shows a preview of its items, and moving away hides it', async () => {
  const two = [...ITEMS, { id: 5, kind: 'news', title: 'News E', day: '2026-12-12', link: null, summary: null }];
  const page = await newsPage({ all: ok(two) });
  const [preview] = page.mount.querySelectorAll('[role="tooltip"]');
  assert.ok(preview.hidden, 'the preview shows before anything is pointed at');
  const day = dayButtons(page)[1];
  fire(day, 'mouseenter');
  assert.equal(preview.hidden, false);
  assert.match(preview.textContent, /: 2/);
  // One line per item, with its kind and its title
  const lines = preview.byTag('li').map((line) => line.textContent);
  assert.equal(lines.length, 2);
  assert.ok(lines[0].includes('kind_press') && lines[0].includes('Article C'), lines[0]);
  assert.ok(lines[1].includes('kind_news') && lines[1].includes('News E'), lines[1]);
  assert.equal(day.getAttribute('aria-describedby'), 'odin-day-preview');
  fire(day, 'mouseleave');
  assert.ok(preview.hidden);
  assert.equal(day.getAttribute('aria-describedby'), null);
  // The keyboard does the same
  fire(day, 'focus');
  assert.equal(preview.hidden, false);
  fire(day, 'blur');
  assert.ok(preview.hidden);
});

test('pointing at an item in the list marks its day on the calendar', async () => {
  const page = await newsPage({ all: ok(ITEMS) });
  const card = listCards(page).find((item) => item.getAttribute('data-day') === '2026-12-12');
  fire(card, 'mouseenter');
  assert.equal(dayButtons(page)[1].getAttribute('data-marked'), 'true');
  assert.equal(dayButtons(page)[0].getAttribute('data-marked'), null);
  fire(card, 'mouseleave');
  assert.equal(dayButtons(page)[1].getAttribute('data-marked'), null);
  fire(card, 'focusin');
  assert.equal(dayButtons(page)[1].getAttribute('data-marked'), 'true');
});

const HEADLINES = { status: 200, body: { source: { name: 'Example News', url: 'https://example.org/news/' }, resources: [
  { id: 5, title: 'Fifth story', url: 'https://example.org/e' },
  { id: 4, title: 'Fourth story', url: 'https://example.org/d' },
  { id: 3, title: 'Third story', url: 'https://example.org/c' },
  { id: 2, title: 'Second story', url: 'https://example.org/b' },
] } };
const vrPart = (page, which) => page.mount.querySelectorAll(`[data-odin-vr="${which}"]`)[0];

test('VR news is a tab of the News page, after ODIN\'s own kinds', async () => {
  assert.deepEqual(TABS, [...KINDS, VR]);
  const page = await newsPage({ all: ok(ITEMS), vr: HEADLINES });
  assert.equal(page.tab(VR).getAttribute('role'), 'tab');
  assert.equal(page.tab(VR).textContent, 'pick_vr');
});

test('the All tab shows the newest VR headlines under ODIN\'s items, and its button opens the VR news tab', async () => {
  const page = await newsPage({ all: ok(ITEMS), vr: HEADLINES });
  const preview = vrPart(page, 'preview');
  assert.ok(preview, 'the All tab has no VR headlines');
  const titles = preview.byTag('a').filter((link) => link.getAttribute('class') === 'ocs__nav-card').map((link) => link.textContent);
  assert.equal(titles.length, VR_PREVIEW);
  assert.ok(titles[0].includes('Fifth story') && titles[2].includes('Third story'));
  // ODIN's own items come first
  const panelText = page.mount.querySelectorAll('[role="tabpanel"]')[0].textContent;
  assert.ok(panelText.indexOf('Article C') < panelText.indexOf('Fifth story'));
  const more = preview.byTag('button')[0];
  assert.equal(more.textContent, 'vr_see_all');
  await more.press();
  await settled();
  assert.equal(page.tab(VR).getAttribute('aria-selected'), 'true');
  assert.ok(vrPart(page, 'all'), 'the button did not open the VR news tab');
  assert.equal(page.vrCalls(), 1, 'the headlines were loaded twice');
});

test('the VR news tab shows every headline, with no calendar, and the board takes the whole width', async () => {
  const page = await newsPage({ all: ok(ITEMS), event: ok(ITEMS.filter((item) => item.kind === 'event')), vr: HEADLINES });
  await page.pick(VR);
  const all = vrPart(page, 'all');
  assert.equal(all.byTag('h2')[0].textContent, 'vr_title');
  assert.equal(all.byTag('a').filter((link) => link.getAttribute('class') === 'ocs__hub-card').length, 1);
  assert.equal(all.byTag('a').filter((link) => link.getAttribute('class') === 'ocs__nav-card').length, 3);
  assert.equal(page.mount.byTag('table').length, 0, 'the calendar is still there');
  assert.equal(page.mount.querySelectorAll('[data-view="vr"]').length, 1);
  // Back to ODIN's items: the calendar returns
  await page.pick('event');
  assert.equal(page.mount.byTag('table').length, 1);
  assert.equal(page.mount.querySelectorAll('[data-view="kinds"]').length, 1);
});

test('when the headlines fail, ODIN\'s items still show, and the VR news tab says so and offers to try again', async () => {
  const page = await newsPage({ all: ok(ITEMS), vr: { status: 500, body: null } });
  assert.ok(page.mount.textContent.includes('Article C'));
  assert.equal(vrPart(page, 'preview'), undefined);
  await page.pick(VR);
  assert.ok(page.mount.textContent.includes('vr_failed'));
  assert.ok(page.mount.byTag('button').some((button) => button.textContent === 'retry'));
  const none = await newsPage({ all: ok(ITEMS), vr: { status: 200, body: { resources: [] } } });
  await none.pick(VR);
  assert.ok(none.mount.textContent.includes('vr_nothing_yet'));
});

test('the All tab with nothing posted still shows the VR headlines', async () => {
  const page = await newsPage({ all: ok([]), vr: HEADLINES });
  assert.ok(page.mount.textContent.includes('nothing_yet'));
  assert.ok(vrPart(page, 'preview'));
});

test('an address ending in ?show=vr opens the VR news tab', async () => {
  assert.equal(firstTab('?show=vr'), VR);
  for (const other of ['', '?show=news', undefined, null]) assert.equal(firstTab(other), 'all');
  const page = await newsPage({ all: ok(ITEMS), vr: HEADLINES }, { search: '?show=vr' });
  assert.equal(page.tab(VR).getAttribute('aria-selected'), 'true');
  assert.ok(vrPart(page, 'all'));
  assert.deepEqual(page.calls, [], 'ODIN\'s items were loaded for the VR news tab');
});

test('VR news is out of the menu, and its old address still has a page', () => {
  const config = readFileSync(new URL('../../../../_config.yml', import.meta.url), 'utf8');
  const menu = config.match(/^  menu: \[([^\]]*)\]$/m)[1].split(',').map((name) => name.trim());
  assert.ok(menu.includes('news') && !menu.includes('vr_news'), 'VR news is in the menu');
  assert.match(config, /^    vr_news: "\/vr-news\/"$/m);
});

test('a calendar file holds the event as a whole day, with its title, summary and link', () => {
  const file = calendarFile({ id: 7, title: 'Demo day, San Diego', day: '2027-01-31', summary: 'Try it; free', link: 'https://example.org/e' },
    new Date('2026-12-18T10:00:00Z'));
  const lines = file.split('\r\n');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  for (const line of ['UID:odin-event-7@odin.opencodingsociety.com', 'DTSTAMP:20261218T100000Z', 'DTSTART;VALUE=DATE:20270131',
    'DTEND;VALUE=DATE:20270201', 'SUMMARY:Demo day\\, San Diego', 'DESCRIPTION:Try it\\; free', 'URL:https://example.org/e']) {
    assert.ok(lines.includes(line), `no ${line} in ${file}`);
  }
  assert.ok(file.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  assert.equal(nextDay('2027-12-31'), '2028-01-01');
});

test('only an event on today or later is upcoming', () => {
  assert.equal(upcomingEvent({ kind: 'event', day: TODAY }, TODAY), true);
  assert.equal(upcomingEvent({ kind: 'event', day: '2026-12-01' }, TODAY), false);
  assert.equal(upcomingEvent({ kind: 'press', day: '2026-12-12' }, TODAY), false);
});

test('an upcoming event has Add to calendar, and a past event has no buttons, even with a backend without RSVPs', async () => {
  const { mount } = await newsPage({ all: ok(ITEMS) });
  const files = mount.querySelectorAll('[download]');
  assert.deepEqual(files.map((link) => link.getAttribute('download')), ['odin-event-4.ics']);
  assert.match(files[0].getAttribute('href'), /^data:text\/calendar;charset=utf-8,BEGIN%3AVCALENDAR/);
  assert.equal(mount.querySelectorAll('[data-going]').length, 0);
  assert.doesNotMatch(mount.textContent, /going/);
});

test('a signed-in visitor can say they are going, and take it back, and the count follows', async () => {
  const page = await newsPage({ all: ok(ITEMS), rsvps: {
    [RSVPS_PATH]: { status: 200, body: { counts: { 4: 2 } } },
    [`${RSVPS_PATH}/mine`]: { status: 200, body: { going: [] } },
    [`PUT ${RSVPS_PATH}/4`]: { status: 200, body: { id: 4, going: true, count: 3 } },
    [`DELETE ${RSVPS_PATH}/4`]: { status: 200, body: { id: 4, going: false, count: 2 } },
  } });
  const button = () => page.mount.querySelectorAll('[data-going="4"]')[0];
  assert.match(page.mount.textContent, /2 going/);
  assert.equal(button().getAttribute('aria-pressed'), 'false');
  await button().press();
  assert.deepEqual(page.sent.at(-1), { method: 'PUT', path: `${RSVPS_PATH}/4` });
  assert.equal(button().getAttribute('aria-pressed'), 'true');
  assert.match(page.mount.textContent, /3 going/);
  await button().press();
  assert.deepEqual(page.sent.at(-1), { method: 'DELETE', path: `${RSVPS_PATH}/4` });
  assert.match(page.mount.textContent, /2 going/);
});

test('a visitor who is not signed in sees the count but no I\'m going button', async () => {
  const page = await newsPage({ all: ok(ITEMS), rsvps: {
    [RSVPS_PATH]: { status: 200, body: { counts: {} } },
    [`${RSVPS_PATH}/mine`]: { status: 401, body: null },
  } });
  assert.match(page.mount.textContent, /0 going/);
  assert.equal(page.mount.querySelectorAll('[data-going]').length, 0);
  assert.equal(page.mount.querySelectorAll('[download]').length, 1);
});
