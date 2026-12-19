// The News and events page: the items an Admin has posted, from GET /api/odin/updates?kind=.
// A visitor picks a kind (all, events, press or news) and the backend sends that kind in order:
// coming items first, then earlier ones. This page shows them under those two headings, and on a
// month calendar that marks the days with an item. Picking a marked day shows that day's items.
// The calendar is on the left and the list on the right. Pointing at a marked day (or moving the
// keyboard to it) shows a preview of what is on it, and pointing at an item marks its day.
// The VR news headlines are here too (js/vr-news.js): all of them in a VR news tab of their own,
// and the newest few under ODIN's items in the All tab. If they can't be loaded, ODIN's items
// still show.
// Written with the help of an AI tool (Claude Code).

import { fill, h, messageBox, s } from './dom.js';
import { RESOURCES_PATH, headlines } from './vr-news.js';

export const UPDATES_PATH = '/api/odin/updates';

// What a visitor can pick, in the order of the buttons. The backend knows the same words.
export const KINDS = ['all', 'event', 'press', 'news'];

// The tabs: ODIN's own kinds, then the VR news headlines, which come from GET /api/odin/resources
export const VR = 'vr';
export const TABS = [...KINDS, VR];

// How many VR headlines the All tab shows under ODIN's own items
export const VR_PREVIEW = 3;

// The tab the page opens on: the VR news tab for an address ending in ?show=vr, else All
export function firstTab(search) {
  return typeof search === 'string' && new URLSearchParams(search).get('show') === VR ? VR : 'all';
}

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

// "2027-01-05" from a year, a month counted from 0 and a day, the way the backend writes a date.
export function isoDay(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// A month as rows of seven, Sunday first. Each place holds that day's date as text, or null
// where the row starts before the 1st or runs past the last day.
export function monthWeeks(year, month) {
  const first = new Date(year, month, 1).getDay();
  const last = new Date(year, month + 1, 0).getDate();
  const weeks = [];
  let week = [];
  for (let blank = 0; blank < first; blank += 1) week.push(null);
  for (let day = 1; day <= last; day += 1) {
    week.push(isoDay(year, month, day));
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }
  return weeks;
}

// The items grouped by their day: { "2027-01-15": [item, ...] }, each day's in the order given.
export function byDay(updates) {
  const days = {};
  for (const item of updates) {
    if (!Object.hasOwn(days, item.day)) days[item.day] = [];
    days[item.day].push(item);
  }
  return days;
}

// The month after or before a { year, month }, with `step` 1 or -1. December goes to January.
export function stepMonth({ year, month }, step) {
  const moved = new Date(year, month + step, 1);
  return { year: moved.getFullYear(), month: moved.getMonth() };
}

// The lines of each kind's small picture: a calendar page, a printed page and a megaphone.
const ICON_LINES = {
  event: ['M4 6h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z', 'M3 10h14', 'M7 3v5', 'M13 3v5'],
  press: ['M5 3h10a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M7 7h6', 'M7 10h6', 'M7 13h3'],
  news: ['M3 8v4h3l6 4V4L6 8H3z', 'M15 8a3 3 0 0 1 0 4'],
};

// A kind's picture. It is decoration: the kind's name is written beside it.
export function icon(document, kind) {
  const lines = ICON_LINES[kind] ?? ICON_LINES.news;
  return s(document, 'svg', { viewBox: '0 0 20 20', width: '16', height: '16', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' },
  lines.map((d) => s(document, 'path', { d })));
}

// A small calendar page with the month above and the day as a large number, such as DEC over 16.
// It is decoration: the date is written out in full beside it for a screen reader.
export function dateBadge(document, iso, locale) {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return h(document, 'div', { class: 'ocs__badge', 'aria-hidden': 'true' },
    h(document, 'span', {}, date.toLocaleDateString(locale, { month: 'short' })),
    h(document, 'span', {}, String(date.getDate())));
}

export const RSVPS_PATH = '/api/odin/rsvps';

// "20270115" from "2027-01-15", the way a calendar file writes a whole day
const icsDay = (iso) => iso.replaceAll('-', '');

// The day after, for a whole-day event's end, which a calendar file counts as not included
export function nextDay(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

// Text a calendar file can hold: backslashes, commas, semicolons and new lines escaped
const icsText = (text) => String(text ?? '').replace(/\\/g, '\\\\').replace(/[,;]/g, (mark) => `\\${mark}`).replace(/\r?\n/g, '\\n');

// A calendar file for one event, as a whole-day event on its day. Google Calendar and Apple Calendar
// both open it. Made in the browser, so it needs nothing more from the backend.
export function calendarFile(item, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ODIN Diagnostics concept site//News and events//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:odin-event-${item.id}@odin.opencodingsociety.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDay(item.day)}`,
    `DTEND;VALUE=DATE:${icsDay(nextDay(item.day))}`,
    `SUMMARY:${icsText(item.title)}`,
    item.summary && `DESCRIPTION:${icsText(item.summary)}`,
    typeof item.link === 'string' && item.link.startsWith('https://') && `URL:${item.link}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean);
  return `${lines.join('\r\n')}\r\n`;
}

// True for an event on today or later: the only items that get the calendar and going buttons
export function upcomingEvent(item, today) {
  return item.kind === 'event' && typeof item.day === 'string' && item.day >= today;
}

// One item as a card: its date badge, its kind with its picture, its date, its title, and its summary and link when it has them.
// A link is shown only when it is an https address, as the backend already requires. `idPrefix`
// keeps the title's id apart when the same item is on the page twice.
export function card(document, item, say, locale, idPrefix = 'odin-update', actions = null) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const titleId = `${idPrefix}-${item.id}`;
  const link = typeof item.link === 'string' && item.link.startsWith('https://') ? item.link : null;
  return make('article', { class: 'ocs__card', 'aria-labelledby': titleId, 'data-day': item.day },
    dateBadge(document, item.day, locale),
    make('div', { class: 'ocs__stack' },
    make('p', { class: 'ocs__links' },
      make('span', { class: 'ocs__status-pill ocs__status-pill--neutral' }, icon(document, item.kind), ' ', say[`kind_${item.kind}`] ?? item.kind),
      make('time', { datetime: item.day }, longDay(item.day, locale))),
    make('h3', { id: titleId }, item.title),
    item.summary && make('p', {}, item.summary),
    link && make('p', { class: 'ocs__links' },
      make('a', { class: 'ocs__btn small accent', href: link, target: '_blank', rel: 'noopener noreferrer' }, say.open_link)),
    actions));
}

export function start({ document, mount: root, client, words }) {
  const say = { ...words.common, ...words.page };
  const locale = document.documentElement?.lang || undefined;
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);

  // The buttons that pick a kind, and the panel that shows the chosen kind's items. They are the
  // OCS tab bar, the same as on the admin page.
  const panel = make('div', { class: 'ocs__tabs-panels', id: 'odin-news-panel', role: 'tabpanel', tabindex: '-1' });
  const tabs = TABS.map((kind) => make('button', {
    class: 'ocs__tabs-btn', type: 'button', role: 'tab', id: `odin-news-tab-${kind}`,
    'aria-controls': 'odin-news-panel', 'data-kind': kind,
  }, say[`pick_${kind}`]));

  // The month calendar, above the list. Its frame is built once. A draw changes only the month's
  // name, the days and what is under them, so a screen reader hears the change and the keyboard
  // stays on the button that was pressed. The month it shows is kept while the visitor changes kind.
  const calendar = make('div', {});
  let shown = null; // { year, month } on screen
  let picked = null; // the day whose items are shown under the calendar
  let loaded = { updates: [], today: '' };
  const monthOf = (day) => ({ year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) - 1 });

  const monthTitle = make('h2', { id: 'odin-news-month', 'aria-live': 'polite' });
  const dayRows = make('tbody', {});
  const dayLine = make('p', { role: 'status' });
  const dayCards = make('div', { class: 'ocs__stack' });
  // The preview of a marked day, shown beside the day the pointer or the keyboard is on
  const preview = make('div', { class: 'ocs__callout', role: 'tooltip', id: 'odin-day-preview', hidden: true });
  // A short word on the button, and the full one for a screen reader
  const move = (label, name, step) => {
    const button = make('button', { class: 'ocs__btn small accent', type: 'button', 'aria-label': name }, label);
    button.addEventListener('click', () => {
      shown = step === 0 ? monthOf(loaded.today) : stepMonth(shown, step);
      picked = null;
      drawCalendar();
    });
    return button;
  };
  // January 4, 2026 is a Sunday, so the seven days from it give the weekday names in order
  const weekdays = [0, 1, 2, 3, 4, 5, 6].map((offset) => new Date(2026, 0, 4 + offset));
  const frame = make('section', { class: 'ocs__card ocs__stack', 'aria-labelledby': 'odin-news-month' },
    make('div', { class: 'ocs__links' }, monthTitle,
      move(say.prev_short, say.prev_month, -1), move(say.this_month, say.this_month, 0), move(say.next_short, say.next_month, 1)),
    make('table', { class: 'ocs__table', 'aria-labelledby': 'odin-news-month' },
      make('thead', {}, make('tr', {}, weekdays.map((date) => make('th', { scope: 'col',
        abbr: date.toLocaleDateString(locale, { weekday: 'long' }) }, date.toLocaleDateString(locale, { weekday: 'short' }))))),
      dayRows),
    dayLine,
    dayCards,
    preview);

  // The preview lists the day's items: each one's kind and title. It sits under the day's square,
  // inside the calendar, wherever the square is.
  function showPreview(day, button) {
    const items = byDay(loaded.updates)[day] ?? [];
    preview.replaceChildren(
      make('p', {}, make('strong', {}, fill(items.length === 1 ? say.day_one : say.day_many, { day: longDay(day, locale), n: items.length }))),
      make('ul', {}, items.map((item) => make('li', {}, icon(document, item.kind), ' ', make('span', {}, say[`kind_${item.kind}`] ?? item.kind), ': ', item.title))));
    const place = button.getBoundingClientRect?.();
    const box = frame.getBoundingClientRect?.();
    if (place && box) {
      preview.style?.setProperty('--odin-preview-x', `${Math.round(place.left - box.left)}px`);
      preview.style?.setProperty('--odin-preview-y', `${Math.round(place.bottom - box.top)}px`);
    }
    preview.hidden = false;
    button.setAttribute('aria-describedby', 'odin-day-preview');
  }
  function hidePreview(button) {
    preview.hidden = true;
    button.removeAttribute('aria-describedby');
  }

  // Pointing at an item in the list marks its day on the calendar, when that month is showing
  function markDay(day, marked) {
    for (const button of dayRows.querySelectorAll(`[data-day="${day}"]`)) {
      if (marked) button.setAttribute('data-marked', 'true');
      else button.removeAttribute('data-marked');
    }
  }
  function linkCards(cards) {
    for (const card of cards) {
      const day = card.getAttribute('data-day');
      for (const [on, marked] of [['mouseenter', true], ['mouseleave', false], ['focusin', true], ['focusout', false]]) {
        card.addEventListener(on, () => markDay(day, marked));
      }
    }
    return cards;
  }

  // `focusDay` is the day whose button takes the keyboard again after the days are redrawn
  function drawCalendar(focusDay = null) {
    const { updates, today } = loaded;
    const days = byDay(updates);
    monthTitle.textContent = new Date(shown.year, shown.month, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    const count = (day) => {
      const items = days[day] ?? [];
      return fill(items.length === 1 ? say.day_one : say.day_many, { day: longDay(day, locale), n: items.length });
    };
    const cell = (day) => {
      if (day === null) return make('td', {});
      const number = String(Number(day.slice(8)));
      const current = day === today ? 'date' : null;
      if (!Object.hasOwn(days, day)) return make('td', { 'aria-current': current }, number);
      const button = make('button', {
        class: 'ocs__btn small accent fill', type: 'button', 'data-day': day, 'aria-current': current,
        'aria-pressed': day === picked ? 'true' : 'false',
        'aria-label': current ? `${say.today_mark}, ${count(day)}` : count(day),
      }, number);
      button.addEventListener('click', () => {
        picked = day === picked ? null : day;
        drawCalendar(day);
      });
      for (const on of ['mouseenter', 'focus']) button.addEventListener(on, () => showPreview(day, button));
      for (const on of ['mouseleave', 'blur']) button.addEventListener(on, () => hidePreview(button));
      return make('td', { 'aria-current': current }, button);
    };
    preview.hidden = true;
    dayRows.replaceChildren(...monthWeeks(shown.year, shown.month).map((week) => make('tr', {}, week.map(cell))));
    // Under the calendar: one line a screen reader hears, then the picked day's items. Their ids
    // differ from the same items' in the list below.
    const pickedItems = picked ? days[picked] ?? [] : [];
    dayLine.textContent = pickedItems.length === 0 ? say.pick_day : count(picked);
    dayCards.replaceChildren(...pickedItems.map((item) => eventCard(item, 'odin-day-update')));
    if (focusDay) dayRows.querySelectorAll(`[data-day="${focusDay}"]`)[0]?.focus();
  }

  // Only the newest pick is shown, so a slow answer to an earlier pick cannot replace it
  let asked = 0;

  // Who is going to each upcoming event, loaded once: counts for everyone, and the events the
  // visitor is going to when they are signed in. A backend without RSVPs answers 404, and then
  // only Add to calendar is shown.
  const rsvp = { loaded: null, counts: {}, going: new Set(), signedIn: false, parts: new Map() };
  async function loadRsvps() {
    if (rsvp.loaded) return rsvp.loaded;
    rsvp.loaded = (async () => {
      const counts = await client.get(RSVPS_PATH);
      if (counts.status !== 200 || typeof counts.body?.counts !== 'object' || counts.body.counts === null) return false;
      rsvp.counts = counts.body.counts;
      const mine = await client.get(`${RSVPS_PATH}/mine`);
      rsvp.signedIn = mine.status === 200 && Array.isArray(mine.body?.going);
      if (rsvp.signedIn) rsvp.going = new Set(mine.body.going);
      return true;
    })();
    return rsvp.loaded;
  }

  // Every card of an event shows the same count and button, so a change shows on both
  function showRsvp(id) {
    const count = rsvp.counts[String(id)] ?? 0;
    const going = rsvp.going.has(id);
    for (const { line, button } of rsvp.parts.get(id) ?? []) {
      line.textContent = fill(count === 1 ? say.going_one : say.going_many, { n: count });
      if (button) {
        button.setAttribute('aria-pressed', String(going));
        button.textContent = going ? say.going_yes : say.going;
      }
    }
  }

  async function toggleGoing(id, button) {
    if (button.disabled) return;
    button.disabled = true;
    const going = rsvp.going.has(id);
    const answer = going ? await client.remove(`${RSVPS_PATH}/${id}`) : await client.put(`${RSVPS_PATH}/${id}`);
    button.disabled = false;
    if (answer.status !== 200 || typeof answer.body?.count !== 'number') {
      for (const part of rsvp.parts.get(id) ?? []) part.problem.textContent = answer.status === 0 ? say.offline : say.going_failed;
      return;
    }
    rsvp.counts[String(id)] = answer.body.count;
    if (answer.body.going) rsvp.going.add(id); else rsvp.going.delete(id);
    for (const part of rsvp.parts.get(id) ?? []) part.problem.textContent = '';
    showRsvp(id);
  }

  // Under an upcoming event: Add to calendar for everyone, and with RSVPs the count and, for a
  // signed-in visitor, the I'm going button
  function eventActions(item, withRsvps) {
    if (!upcomingEvent(item, loaded.today)) return null;
    const file = make('a', { class: 'ocs__btn small', download: `odin-event-${item.id}.ics`,
      href: `data:text/calendar;charset=utf-8,${encodeURIComponent(calendarFile(item))}` }, say.add_calendar);
    if (!withRsvps) return make('p', { class: 'ocs__links' }, file);
    const line = make('span', { class: 'ocs__text' });
    const problem = make('span', { role: 'alert' });
    let button = null;
    if (rsvp.signedIn) {
      button = make('button', { class: 'ocs__btn small accent', type: 'button', 'data-going': item.id });
      button.addEventListener('click', () => toggleGoing(item.id, button));
    }
    const parts = rsvp.parts.get(item.id) ?? [];
    parts.push({ line, button, problem });
    rsvp.parts.set(item.id, parts);
    const actions = make('p', { class: 'ocs__links' }, button, file, line, problem);
    showRsvp(item.id);
    return actions;
  }
  let withRsvps = false;
  const eventCard = (item, idPrefix) => card(document, item, say, locale, idPrefix, eventActions(item, withRsvps));

  // The VR headlines, loaded once and kept, so moving between tabs does not ask again
  let vrAnswer = null;
  const vrHeadlines = async () => {
    if (vrAnswer?.status !== 200) vrAnswer = await client.get(RESOURCES_PATH);
    return vrAnswer;
  };

  // The VR news tab: every headline, with no calendar, since headlines have no day of their own
  async function chooseVr(mine) {
    board.setAttribute('data-view', VR);
    calendar.replaceChildren();
    const answer = await vrHeadlines();
    if (mine !== asked) return;
    if (answer.status !== 200 || !Array.isArray(answer.body?.resources)) {
      panel.replaceChildren(messageBox(document, answer.status === 0 ? say.offline : say.vr_failed,
        { label: say.retry, onClick: () => choose(VR) }));
      return;
    }
    panel.replaceChildren(headlines(document, answer.body, say, { title: say.vr_title })
      ?? messageBox(document, say.vr_nothing_yet));
  }

  // Under ODIN's items in the All tab: the newest few headlines and a button to the VR news tab.
  // Left out when there are none or they can't be loaded.
  async function addVrPreview(mine, list) {
    const answer = await vrHeadlines();
    if (mine !== asked || answer.status !== 200) return;
    const more = make('button', { class: 'ocs__btn medium accent', type: 'button' }, say.vr_see_all);
    more.addEventListener('click', () => choose(VR).then(() => tabs.find((tab) => tab.getAttribute('data-kind') === VR)?.focus()));
    const preview = headlines(document, answer.body, say, { title: say.vr_preview_title, id: 'odin-vr-preview-title', limit: VR_PREVIEW, more });
    if (preview) list.append(preview);
  }

  async function choose(kind) {
    for (const tab of tabs) {
      const chosen = tab.getAttribute('data-kind') === kind;
      tab.setAttribute('aria-selected', chosen ? 'true' : 'false');
      tab.setAttribute('class', chosen ? 'ocs__tabs-btn active text-blue-500 border-blue-500' : 'ocs__tabs-btn');
    }
    panel.setAttribute('aria-labelledby', `odin-news-tab-${kind}`);
    panel.replaceChildren(make('p', { role: 'status' }, say.loading));

    const mine = ++asked;
    if (kind === VR) return chooseVr(mine);
    board.setAttribute('data-view', 'kinds');
    const answer = await client.get(`${UPDATES_PATH}?kind=${kind}`);
    if (mine !== asked) return;

    if (answer.status !== 200 || !Array.isArray(answer.body?.updates) || !/^\d{4}-\d{2}-\d{2}$/.test(answer.body.today)) {
      calendar.replaceChildren();
      panel.replaceChildren(messageBox(document, answer.status === 0 ? say.offline : say.failed,
        { label: say.retry, onClick: () => choose(kind) }));
      return;
    }
    const { updates, today } = answer.body;
    loaded = { updates, today };
    rsvp.parts.clear();
    withRsvps = updates.some((item) => upcomingEvent(item, today)) ? await loadRsvps() : withRsvps;
    if (mine !== asked) return;
    if (shown === null) shown = monthOf(today);
    picked = null;
    calendar.replaceChildren(frame);
    drawCalendar();
    const list = make('div', { class: 'ocs__stack ocs__stack--wide' });
    if (updates.length === 0) {
      list.append(messageBox(document, kind === 'all' ? say.nothing_yet : say.nothing_of_kind));
    } else {
      const { coming, earlier } = split(updates, today);
      const group = (id, title, items) => items.length > 0 && make('section', { class: 'ocs__stack', 'aria-labelledby': id },
        make('h2', { id }, title), linkCards(items.map((item) => eventCard(item, 'odin-update'))));
      for (const part of [group('odin-news-coming', say.coming, coming), group('odin-news-earlier', say.earlier, earlier)]) {
        if (part) list.append(part);
      }
    }
    panel.replaceChildren(list);
    if (kind === 'all') await addVrPreview(mine, list);
  }

  for (const tab of tabs) tab.addEventListener('click', () => choose(tab.getAttribute('data-kind')));
  const board = make('div', { class: 'ocs__split', 'data-view': 'kinds' }, calendar, panel);
  root.replaceChildren(
    make('div', { class: 'ocs__tabs' }, make('div', { class: 'ocs__tabs-list', role: 'tablist', 'aria-label': say.pick_label }, tabs)),
    board);

  return choose(firstTab(document.defaultView?.location?.search));
}
