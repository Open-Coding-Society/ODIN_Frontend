// The admin page's pilot requests: every request for a pilot or trial sent from the contact form,
// from GET /api/odin/pilots, which only an Admin may read. It looks like the other Inbox tabs: a
// Refresh button, the numbers, then a card for each request. Each card has its status, the kind of
// organization, the day it was sent, who sent it, the details they gave, and a small form that
// sets its status and next follow-up through PUT /api/odin/pilots/<id>. A search and a status
// filter sit above the cards; the default view is the requests that need attention, oldest first.
// Written with the help of an AI tool.

import { fill, h, messageBox, tiles } from './dom.js';
import { longDay } from './news.js';

export const PILOTS_PATH = '/api/odin/pilots';
export const STATUSES = ['new', 'contacted', 'closed'];
export const FILTERS = ['attention', 'all', ...STATUSES];

// The pill each status is shown with: a new request waits on the team, a closed one is done
export const PILL = {
  new: 'ocs__status-pill ocs__status-pill--warn',
  contacted: 'ocs__status-pill ocs__status-pill--neutral',
  closed: 'ocs__status-pill ocs__status-pill--good',
};

// How many requests have each status, and how many need attention
export function pilotCounts(data) {
  const counts = { attention: data.attention.length, new: 0, contacted: 0, closed: 0 };
  for (const row of data.requests) if (row.status in counts) counts[row.status] += 1;
  return counts;
}

// The requests a filter and a search show. "attention" keeps the backend's order (oldest first);
// the rest keep the newest first. The search looks in the organization, the name and the email.
export function matchPilots(data, filter = 'attention', query = '') {
  const byId = new Map(data.requests.map((row) => [row.id, row]));
  const candidates = filter === 'attention'
    ? data.attention.map((id) => byId.get(id)).filter(Boolean)
    : data.requests.filter((row) => filter === 'all' || row.status === filter);
  const words = query.trim().toLowerCase();
  return candidates.filter((row) => !words
    || [row.organization, row.name, row.email].some((value) => String(value ?? '').toLowerCase().includes(words)));
}

// The kind of organization, about how many athletes and when the season starts, for a request
// that gave them, and the next follow-up, as [name, value] pairs. Nothing for what is missing.
export function pilotFacts(row, say, locale) {
  return [
    row.athletes && [say.pilot_athletes, String(row.athletes)],
    row.season && [say.pilot_season, row.season],
    row.follow_up && [say.follow_up, longDay(row.follow_up, locale)],
  ].filter(Boolean);
}

// `refused(answer, retry)` shows the admin page's own message for a request that was not answered
// (sign in, not an Admin, no connection) and says whether it did.
export async function showPilots({ document, mount, client, say, locale, refused = () => false, notice = '' }) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const reload = (line = '') => showPilots({ document, mount, client, say, locale, refused, notice: line });

  mount.replaceChildren(make('p', { role: 'status' }, say.loading));
  const answer = await client.get(PILOTS_PATH);
  if (refused(answer, () => reload())) return;
  if (answer.status !== 200 || !Array.isArray(answer.body?.requests) || !Array.isArray(answer.body?.attention)) {
    mount.replaceChildren(messageBox(document, say.pilot_failed, { label: say.retry, onClick: () => reload() }));
    return;
  }
  const data = answer.body;
  const counts = pilotCounts(data);
  const refresh = make('button', { class: 'ocs__btn small accent', type: 'button' }, say.refresh);
  refresh.addEventListener('click', () => reload());

  function card(row) {
    const titleId = `odin-pilot-${row.id}`;
    const status = make('select', { class: 'ocs__input', id: `${titleId}-status`, 'data-pilot-status': row.id },
      STATUSES.map((value) => make('option', { value, selected: row.status === value }, say[`pilot_${value}`])));
    const date = make('input', { type: 'date', class: 'ocs__input', id: `${titleId}-follow-up`, value: row.follow_up || '' });
    function syncDate() {
      // A follow-up day only means something for a request the team has contacted
      if (status.value === 'contacted') { date.removeAttribute('disabled'); date.setAttribute('required', ''); }
      else { date.setAttribute('disabled', ''); date.removeAttribute('required'); }
    }
    syncDate();
    status.addEventListener('change', syncDate);
    const save = make('button', { type: 'submit', class: 'ocs__btn small accent', 'data-pilot': row.id }, say.save_pilot);
    const problem = make('span', { role: 'alert' });
    const form = make('form', { class: 'ocs__stack odin__pilot-form' },
      make('div', { class: 'odin__admin-tools' },
        make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: status.getAttribute('id') }, say.pilot_status), status),
        make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: date.getAttribute('id') }, say.follow_up), date)),
      make('p', { class: 'ocs__links' }, save, problem));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (save.disabled) return;
      save.disabled = true;
      save.textContent = say.pilot_saving;
      problem.textContent = '';
      const sent = await client.put(`${PILOTS_PATH}/${row.id}`,
        { status: status.value, follow_up: status.value === 'contacted' ? date.value : null });
      if (sent.status === 200) { await reload(say.pilot_saved); return; }
      save.disabled = false;
      save.textContent = say.save_pilot;
      if (sent.status !== 0 && refused(sent, () => reload())) return;
      problem.textContent = sent.status === 0 ? say.offline : sent.body?.message || say.pilot_update_failed;
    });
    const facts = pilotFacts(row, say, locale);
    return make('article', { class: 'ocs__card ocs__stack', 'aria-labelledby': titleId, 'data-pilot-card': row.id },
      make('p', { class: 'ocs__links' },
        make('span', { class: PILL[row.status] ?? PILL.new }, say[`pilot_${row.status}`] ?? row.status),
        row.kind && make('span', {}, say.pilot_kind_names?.[row.kind] ?? row.kind),
        row.submitted && make('span', {}, fill(say.sent_at, { date: longDay(row.submitted, locale) }))),
      make('h3', { id: titleId }, row.organization),
      make('p', {}, row.name, ' · ', make('a', { href: `mailto:${row.email}` }, row.email)),
      facts.length ? make('dl', { class: 'ocs__facts' }, facts.map(([name, value]) => make('div', {}, make('dt', {}, name), make('dd', {}, value)))) : null,
      row.message && make('p', {}, row.message),
      form);
  }

  // The search and the status filter, and the cards they show
  const search = make('input', { class: 'ocs__input', type: 'search', id: 'odin-pilot-search' });
  const filter = make('select', { class: 'ocs__input', id: 'odin-pilot-filter' },
    FILTERS.map((value) => make('option', { value }, value === 'attention' ? say.attention : value === 'all' ? say.all_pilots : say[`pilot_${value}`])));
  const count = make('p', { role: 'status' });
  const cards = make('div', { class: 'ocs__card-grid' });
  function render() {
    const rows = matchPilots(data, filter.value, search.value);
    count.textContent = fill(say.pilot_count, { shown: rows.length, total: data.requests.length });
    cards.replaceChildren(...(rows.length ? rows.map(card)
      : [messageBox(document, data.requests.length ? say.pilot_no_matches : say.no_pilots)]));
  }
  search.addEventListener('input', render);
  filter.addEventListener('change', render);
  render();

  const status = make('p', { role: 'status', tabindex: '-1' }, notice);
  mount.replaceChildren(make('div', { class: 'ocs__stack' },
    make('p', { class: 'ocs__links' }, refresh),
    tiles(document, [
      { label: say.attention, value: counts.attention },
      { label: say.pilot_new, value: counts.new },
      { label: say.pilot_contacted, value: counts.contacted },
      { label: say.pilot_closed, value: counts.closed },
    ]),
    status,
    make('h3', {}, say.pilots_heading),
    make('div', { class: 'odin__admin-tools' },
      make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: 'odin-pilot-search' }, say.pilot_search), search),
      make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: 'odin-pilot-filter' }, say.pilot_filter), filter)),
    count,
    cards));
  if (notice) status.focus();
}
