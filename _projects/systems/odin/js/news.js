// The News and events page: the items an Admin has posted, from GET /api/odin/updates?kind=.
// A visitor picks a kind (all, events, press or news) and the backend sends that kind in order:
// coming items first, then earlier ones. This page shows them under those two headings.
// Written with the help of an AI tool (Claude Code).

import { h, messageBox } from './dom.js';

export const UPDATES_PATH = '/api/odin/updates';

// What a visitor can pick, in the order of the buttons. The backend knows the same words.
export const KINDS = ['all', 'event', 'press', 'news'];

// A full date such as "January 15, 2027" from the backend's "2027-01-15".
export function longDay(iso, locale) {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
}

// The items in two lists, keeping the backend's order: the ones dated today or later, and the
// ones before today. Both dates are text like "2027-01-15", which sorts the same as the days do.
export function split(updates, today) {
  const coming = [];
  const earlier = [];
  for (const item of updates) {
    if (item.day >= today) coming.push(item);
    else earlier.push(item);
  }
  return { coming, earlier };
}

// One item as a card: its kind and date, its title, and its summary and link when it has them.
// A link is shown only when it is an https address, as the backend already requires.
export function card(document, item, say, locale) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const titleId = `odin-update-${item.id}`;
  const link = typeof item.link === 'string' && item.link.startsWith('https://') ? item.link : null;
  return make('article', { class: 'ocs__card ocs__stack', 'aria-labelledby': titleId },
    make('p', { class: 'ocs__links' },
      make('span', { class: 'ocs__status-pill ocs__status-pill--neutral' }, say[`kind_${item.kind}`] ?? item.kind),
      make('time', { datetime: item.day }, longDay(item.day, locale))),
    make('h3', { id: titleId }, item.title),
    item.summary && make('p', {}, item.summary),
    link && make('p', { class: 'ocs__links' },
      make('a', { class: 'ocs__btn small accent', href: link, target: '_blank', rel: 'noopener noreferrer' }, say.open_link)));
}

export function start({ document, mount: root, client, words }) {
  const say = { ...words.common, ...words.page };
  const locale = document.documentElement?.lang || undefined;
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);

  // The buttons that pick a kind, and the panel that shows the chosen kind's items. They are the
  // OCS tab bar, the same as on the admin page.
  const panel = make('div', { class: 'ocs__tabs-panels', id: 'odin-news-panel', role: 'tabpanel', tabindex: '-1' });
  const tabs = KINDS.map((kind) => make('button', {
    class: 'ocs__tabs-btn', type: 'button', role: 'tab', id: `odin-news-tab-${kind}`,
    'aria-controls': 'odin-news-panel', 'data-kind': kind,
  }, say[`pick_${kind}`]));

  // Only the newest pick is shown, so a slow answer to an earlier pick cannot replace it
  let asked = 0;

  async function choose(kind) {
    for (const tab of tabs) {
      const chosen = tab.getAttribute('data-kind') === kind;
      tab.setAttribute('aria-selected', chosen ? 'true' : 'false');
      tab.setAttribute('class', chosen ? 'ocs__tabs-btn active text-blue-500 border-blue-500' : 'ocs__tabs-btn');
    }
    panel.setAttribute('aria-labelledby', `odin-news-tab-${kind}`);
    panel.replaceChildren(make('p', { role: 'status' }, say.loading));

    const mine = ++asked;
    const answer = await client.get(`${UPDATES_PATH}?kind=${kind}`);
    if (mine !== asked) return;

    if (answer.status !== 200 || !Array.isArray(answer.body?.updates) || typeof answer.body.today !== 'string') {
      panel.replaceChildren(messageBox(document, answer.status === 0 ? say.offline : say.failed,
        { label: say.retry, onClick: () => choose(kind) }));
      return;
    }
    const { updates, today } = answer.body;
    if (updates.length === 0) {
      panel.replaceChildren(messageBox(document, kind === 'all' ? say.nothing_yet : say.nothing_of_kind));
      return;
    }
    const { coming, earlier } = split(updates, today);
    const group = (id, title, items) => items.length > 0 && make('section', { class: 'ocs__stack', 'aria-labelledby': id },
      make('h2', { id }, title), items.map((item) => card(document, item, say, locale)));
    panel.replaceChildren(make('div', { class: 'ocs__stack ocs__stack--wide' },
      group('odin-news-coming', say.coming, coming),
      group('odin-news-earlier', say.earlier, earlier)));
  }

  for (const tab of tabs) tab.addEventListener('click', () => choose(tab.getAttribute('data-kind')));
  root.replaceChildren(
    make('div', { class: 'ocs__tabs' }, make('div', { class: 'ocs__tabs-list', role: 'tablist', 'aria-label': say.pick_label }, tabs)),
    panel);

  return choose('all');
}
