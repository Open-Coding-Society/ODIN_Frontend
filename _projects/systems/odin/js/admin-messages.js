// The admin page's messages: the contact form's messages, newest first, from
// GET /api/odin/messages/triage, which only an Admin may read. A search box and Topic and Status
// filters narrow the list; spam stays hidden unless asked for. Each message can be marked handled,
// or new again, through PUT /api/odin/messages.

import { fill, h, messageBox, tiles, when } from './dom.js';

export const MESSAGES_PATH = '/api/odin/messages';
export const TRIAGE_PATH = '/api/odin/messages/triage';

// The backend's topics and statuses (model/odin_message.py), in the order the dropdowns list them
export const TOPICS = ['pilot', 'school', 'press', 'general'];
export const STATUSES = ['new', 'handled', 'spam'];
export const DEFAULT_FILTERS = { search: '', topic: 'all', status: 'all' };

// The status a message is marked with when its button is pressed: the other one.
export const toggled = (status) => (status === 'handled' ? 'new' : 'handled');

// The triage request for these filters. Every value goes through URLSearchParams, so a search
// with & or spaces in it stays one value.
export function triageUrl(filters) {
  const { search, topic, status } = { ...DEFAULT_FILTERS, ...filters };
  return `${TRIAGE_PATH}?${new URLSearchParams({ search: search.trim(), topic, status })}`;
}

// True when the backend has messages but none matched: the three status counts cover the inbox.
export function inboxHasMessages(body) {
  return ['new_count', 'handled_count', 'spam_count'].some((key) => (body?.[key] ?? 0) > 0);
}

const PILLS = { new: 'ocs__status-pill--warn', handled: 'ocs__status-pill--good', spam: 'ocs__status-pill--neutral' };

// `refused(answer)` shows the page's own message for a request that was not answered (sign in,
// not an Admin, no connection) and says whether it did. `focusId` names the control to focus after
// a reload, such as "mark-3" or "filter-topic", so the Admin keeps their place.
export async function showMessages({ document, mount, client, say, locale, refused, focusId = null, filters = DEFAULT_FILTERS }) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const reload = (id, next = filters) => showMessages({ document, mount, client, say, locale, refused, focusId: id, filters: next });

  mount.replaceChildren(make('p', { role: 'status' }, say.loading));
  const answer = await client.get(triageUrl(filters));
  if (refused(answer, () => reload(null))) return;
  if (answer.status !== 200 || !Array.isArray(answer.body?.messages)) {
    mount.replaceChildren(messageBox(document, say.messages_failed, { label: say.retry, onClick: () => reload(null) }));
    return;
  }
  const { messages, counts = {}, new_count: fresh, handled_count: handled } = answer.body;
  const refresh = make('button', { class: 'ocs__btn small accent', type: 'button' }, say.refresh);
  refresh.addEventListener('click', () => reload(null));
  const focusable = {};

  // The search and filters. A dropdown asks again as soon as it changes; the search waits for
  // Enter or the Search button, so the list does not jump while the Admin types.
  const option = (value, label, chosen) => make('option', { value, selected: value === chosen }, label);
  const search = make('input', { class: 'ocs__input', type: 'search', id: 'odin-messages-search', name: 'search',
    maxlength: 100, value: filters.search });
  const topic = make('select', { class: 'ocs__input', id: 'odin-messages-topic', name: 'topic' },
    option('all', say.filter_all, filters.topic), TOPICS.map((value) => option(value, say[`topic_${value}`], filters.topic)));
  const status = make('select', { class: 'ocs__input', id: 'odin-messages-status', name: 'status' },
    option('all', say.filter_all, filters.status), STATUSES.map((value) => option(value, say[`status_${value}`], filters.status)));
  // What the Admin chose. A control that has no value yet keeps the filter it was built with.
  const chosen = () => ({ search: String(search.value ?? filters.search).trim(), topic: topic.value ?? filters.topic,
    status: status.value ?? filters.status });
  const field = (id, label, control) => make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: id }, label), control);
  const form = make('form', { role: 'search', class: 'ocs__stack', 'aria-label': say.messages_filters },
    field('odin-messages-search', say.search_messages, search),
    make('div', { class: 'ocs__grid--col2' },
      field('odin-messages-topic', say.filter_topic, topic),
      field('odin-messages-status', say.filter_status, status)),
    make('p', { class: 'ocs__links' }, make('button', { class: 'ocs__btn small accent', type: 'submit' }, say.search_go)));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    return reload('filter-search', chosen());
  });
  topic.addEventListener('change', () => reload('filter-topic', chosen()));
  status.addEventListener('change', () => reload('filter-status', chosen()));
  Object.assign(focusable, { 'filter-search': search, 'filter-topic': topic, 'filter-status': status });

  const cards = messages.map((message) => {
    const problem = make('span', { role: 'alert' });
    // The control that sent the PUT waits, and a refusal says why.
    async function send(control, change, key) {
      control.disabled = true;
      problem.textContent = '';
      const sent = await client.put(MESSAGES_PATH, { id: message.id, ...change });
      if (sent.status === 200) { await reload(key); return; }
      control.disabled = false;
      if (refused(sent, () => reload(key))) return;
      problem.textContent = sent.body?.message || say.mark_failed;
    }

    const isNew = message.status === 'new';
    const mark = make('button', { class: 'ocs__btn small accent', type: 'button', 'data-message': message.id },
      isNew ? say.mark_handled : say.mark_new);
    mark.addEventListener('click', () => send(mark, { status: toggled(message.status) }, `mark-${message.id}`));
    focusable[`mark-${message.id}`] = mark;
    const titleId = `odin-message-${message.id}`;
    return make('article', { class: 'ocs__card ocs__stack', 'aria-labelledby': titleId },
      make('h3', { id: titleId }, message.name),
      make('p', { class: 'ocs__links' },
        make('span', { class: `ocs__status-pill ${PILLS[message.status] ?? PILLS.new}` }, say[`status_${message.status}`] ?? say.status_new),
        make('span', { class: 'ocs__badge', 'data-topic': message.topic ?? '' },
          message.topic ? say[`topic_${message.topic}`] : say.topic_unsorted),
        make('a', { href: `mailto:${message.email}` }, message.email),
        make('span', {}, fill(say.sent_at, { date: when(message.created_at, locale) }))),
      make('p', {}, message.message),
      make('p', { class: 'ocs__links' }, mark, problem));
  });

  // Nothing to show: an empty inbox, or filters that match nothing in a full one
  let empty = messageBox(document, say.no_messages);
  if (inboxHasMessages(answer.body)) {
    empty = messageBox(document, say.no_matches, { label: say.clear_filters, onClick: () => reload('filter-search', DEFAULT_FILTERS) });
  }

  mount.replaceChildren(make('div', { class: 'ocs__stack' },
    make('p', { class: 'ocs__links' }, refresh),
    tiles(document, [
      { label: say.messages_new, value: fresh },
      { label: say.messages_handled, value: handled },
      ...TOPICS.map((value) => ({ label: say[`topic_${value}`], value: counts[value] ?? 0 })),
    ]),
    form,
    messages.length
      ? make('section', { class: 'ocs__card-grid', 'aria-label': say.messages_list }, cards)
      : empty,
  ));
  focusable[focusId]?.focus();
}
