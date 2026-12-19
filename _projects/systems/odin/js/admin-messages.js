// The admin page's messages: the contact form's messages, newest first, from
// GET /api/odin/messages/triage, which only an Admin may read. A search box and Topic and Status
// filters narrow the list; spam stays hidden unless asked for. Each message can be marked handled,
// new again or spam, filed under another topic and given a private note, all through
// PUT /api/odin/messages, and answered by email. It is laid out like the Feedback tab: the numbers,
// then a card for each message with its status, its topic and the day it was sent.

import { fill, h, messageBox, tiles, when } from './dom.js';

export const MESSAGES_PATH = '/api/odin/messages';
export const TRIAGE_PATH = '/api/odin/messages/triage';

// The backend's topics and statuses (model/odin_message.py), in the order the dropdowns list them
export const TOPICS = ['pilot', 'visit', 'press', 'other'];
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

// A mailto: link to the sender, with the subject already written.
export function replyHref(message, say) {
  return `mailto:${message.email}?subject=${encodeURIComponent(say.reply_subject)}`;
}

// True when the backend has messages but none matched: the three status counts cover the inbox.
export function inboxHasMessages(body) {
  return ['new_count', 'handled_count', 'spam_count'].some((key) => (body?.[key] ?? 0) > 0);
}

const PILLS = { new: 'ocs__status-pill--warn', handled: 'ocs__status-pill--good', spam: 'ocs__status-pill--neutral' };

// `refused(answer)` shows the page's own message for a request that was not answered (sign in,
// not an Admin, no connection) and says whether it did. `focusId` names the control to focus after
// a reload, such as "mark-3" or "filter-topic", so the Admin keeps their place. `onCount` hears the
// number of new messages each time the inbox loads, for the tab's label.
export async function showMessages({ document, mount, client, say, locale, refused, focusId = null, filters = DEFAULT_FILTERS, onCount = () => {} }) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const reload = (id, next = filters) => showMessages({ document, mount, client, say, locale, refused, focusId: id, filters: next, onCount });

  mount.replaceChildren(make('p', { role: 'status' }, say.loading));
  const answer = await client.get(triageUrl(filters));
  if (refused(answer, () => reload(null))) return;
  if (answer.status !== 200 || !Array.isArray(answer.body?.messages)) {
    mount.replaceChildren(messageBox(document, say.messages_failed, { label: say.retry, onClick: () => reload(null) }));
    return;
  }
  const { messages, counts = {}, new_count: fresh, handled_count: handled } = answer.body;
  onCount(fresh);
  const refresh = make('button', { class: 'ocs__btn small accent', type: 'button' }, say.refresh);
  refresh.addEventListener('click', () => reload(null));
  const focusable = {};
  const topicName = (value) => say.topic_names?.[value] ?? value;

  // The search and filters. A dropdown asks again as soon as it changes; the search waits for
  // Enter or the Search button, so the list does not jump while the Admin types.
  const option = (value, label, chosen) => make('option', { value, selected: value === chosen }, label);
  const search = make('input', { class: 'ocs__input', type: 'search', id: 'odin-messages-search', name: 'search',
    maxlength: 100, value: filters.search });
  const topic = make('select', { class: 'ocs__input', id: 'odin-messages-topic', name: 'topic' },
    option('all', say.filter_all, filters.topic), TOPICS.map((value) => option(value, topicName(value), filters.topic)));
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
    // One PUT for any of the card's actions. The control that sent it waits, and a refusal says why.
    async function send(control, change, key) {
      control.disabled = true;
      problem.textContent = '';
      const sent = await client.put(MESSAGES_PATH, { id: message.id, ...change });
      if (sent.status === 200) { await reload(key); return; }
      control.disabled = false;
      if (refused(sent, () => reload(key))) return;
      problem.textContent = sent.body?.message || say.mark_failed;
    }

    const isSpam = message.status === 'spam';
    const isNew = message.status === 'new';
    const mark = isSpam ? null : make('button', { class: 'ocs__btn small accent', type: 'button', 'data-message': message.id },
      isNew ? say.mark_handled : say.mark_new);
    mark?.addEventListener('click', () => send(mark, { status: toggled(message.status) }, `mark-${message.id}`));
    // On a spam card the same button takes it out of spam, back to new
    const spam = make('button', { class: 'ocs__btn small', type: 'button', 'data-spam': message.id },
      isSpam ? say.mark_not_spam : say.mark_spam);
    spam.addEventListener('click', () => send(spam, { status: isSpam ? 'new' : 'spam' }, `spam-${message.id}`));

    const topicId = `odin-message-${message.id}-topic`;
    const topicChoice = make('select', { class: 'ocs__input', id: topicId },
      message.topic ? null : option('', say.topic_unsorted, ''),
      TOPICS.map((value) => option(value, topicName(value), message.topic)));
    const saveTopic = make('button', { class: 'ocs__btn small', type: 'button', 'data-save-topic': message.id }, say.save_topic);
    saveTopic.addEventListener('click', () => {
      if (TOPICS.includes(topicChoice.value)) return send(saveTopic, { topic: topicChoice.value }, `topic-${message.id}`);
      return undefined;
    });

    const noteId = `odin-message-${message.id}-note`;
    const note = make('textarea', { class: 'ocs__input', id: noteId, rows: 2, maxlength: 1000 }, message.note ?? '');
    const saveNote = make('button', { class: 'ocs__btn small', type: 'button', 'data-save-note': message.id }, say.save_note);
    saveNote.addEventListener('click', () => send(saveNote, { note: String(note.value ?? '').trim() }, `note-${message.id}`));

    Object.assign(focusable, { [`mark-${message.id}`]: mark, [`spam-${message.id}`]: spam,
      [`topic-${message.id}`]: topicChoice, [`note-${message.id}`]: note });
    const titleId = `odin-message-${message.id}`;
    return make('article', { class: 'ocs__card ocs__stack', 'aria-labelledby': titleId, 'data-message-card': message.id },
      make('p', { class: 'ocs__links' },
        make('span', { class: `ocs__status-pill ${PILLS[message.status] ?? PILLS.new}` }, say[`status_${message.status}`] ?? say.status_new),
        make('span', { class: 'ocs__badge', 'data-topic': message.topic ?? '' },
          message.topic ? topicName(message.topic) : say.topic_unsorted),
        make('span', {}, fill(say.sent_at, { date: when(message.created_at, locale) })),
        message.handled_by && message.status === 'handled' ? make('span', {}, fill(say.handled_by, { name: message.handled_by })) : null),
      make('h3', { id: titleId }, message.name),
      make('p', {}, make('a', { href: `mailto:${message.email}` }, message.email)),
      make('p', {}, message.message),
      make('div', { class: 'ocs__grid--col2' },
        make('div', { class: 'ocs__field' },
          make('label', { class: 'ocs__label', for: topicId }, say.message_topic), topicChoice,
          make('p', { class: 'ocs__links' }, saveTopic)),
        make('div', { class: 'ocs__field' },
          make('label', { class: 'ocs__label', for: noteId }, say.message_note), note,
          make('p', { class: 'ocs__links' }, saveNote))),
      make('p', { class: 'ocs__links' },
        mark, spam,
        make('a', { class: 'ocs__btn small', href: replyHref(message, say) }, say.reply),
        problem));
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
      ...TOPICS.map((value) => ({ label: topicName(value), value: counts[value] ?? 0 })),
    ]),
    make('h3', {}, say.messages_heading),
    form,
    messages.length
      ? make('section', { class: 'ocs__card-grid', 'aria-label': say.messages_list }, cards)
      : empty,
  ));
  focusable[focusId]?.focus();
}
