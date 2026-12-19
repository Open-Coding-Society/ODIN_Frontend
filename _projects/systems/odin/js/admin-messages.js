// The admin page's messages: every message sent from the contact form, newest first, from
// GET /api/odin/messages, which only an Admin may read. Each can be marked handled, or new again,
// through PUT /api/odin/messages. It is laid out like the Feedback tab: the numbers, then a card
// for each message with its status, its topic and the day it was sent.

import { fill, h, messageBox, tiles, when } from './dom.js';

export const MESSAGES_PATH = '/api/odin/messages';

// The status a message is marked with when its button is pressed: the other one.
export const toggled = (status) => (status === 'handled' ? 'new' : 'handled');

// `refused(answer)` shows the page's own message for a request that was not answered (sign in,
// not an Admin, no connection) and says whether it did.
export async function showMessages({ document, mount, client, say, locale, refused, focusId = null }) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const reload = (id) => showMessages({ document, mount, client, say, locale, refused, focusId: id });

  mount.replaceChildren(make('p', { role: 'status' }, say.loading));
  const answer = await client.get(MESSAGES_PATH);
  if (refused(answer, () => reload(null))) return;
  if (answer.status !== 200 || !Array.isArray(answer.body?.messages)) {
    mount.replaceChildren(messageBox(document, say.messages_failed, { label: say.retry, onClick: () => reload(null) }));
    return;
  }
  const { messages, new_count: fresh, handled_count: handled } = answer.body;
  const refresh = make('button', { class: 'ocs__btn small accent', type: 'button' }, say.refresh);
  refresh.addEventListener('click', () => reload(null));
  let focusTarget = null;

  const cards = messages.map((message) => {
    const isNew = message.status !== 'handled';
    const button = make('button', { class: 'ocs__btn small accent', type: 'button', 'data-message': message.id },
      isNew ? say.mark_handled : say.mark_new);
    const problem = make('span', { role: 'alert' });
    button.addEventListener('click', async () => {
      button.disabled = true;
      problem.textContent = '';
      const marked = await client.put(MESSAGES_PATH, { id: message.id, status: toggled(message.status) });
      if (marked.status === 200) { await reload(message.id); return; }
      button.disabled = false;
      if (refused(marked, () => reload(message.id))) return;
      problem.textContent = marked.body?.message || say.mark_failed;
    });
    if (message.id === focusId) focusTarget = button;
    const titleId = `odin-message-${message.id}`;
    const topic = message.topic ? say.topic_names?.[message.topic] ?? message.topic : null;
    return make('article', { class: 'ocs__card ocs__stack', 'aria-labelledby': titleId, 'data-message-card': message.id },
      make('p', { class: 'ocs__links' },
        make('span', { class: `ocs__status-pill ${isNew ? 'ocs__status-pill--warn' : 'ocs__status-pill--good'}` },
          isNew ? say.status_new : say.status_handled),
        topic && make('span', {}, topic),
        make('span', {}, fill(say.sent_at, { date: when(message.created_at, locale) }))),
      make('h3', { id: titleId }, message.name),
      make('p', {}, make('a', { href: `mailto:${message.email}` }, message.email)),
      make('p', {}, message.message),
      make('p', { class: 'ocs__links' }, button, problem));
  });

  mount.replaceChildren(make('div', { class: 'ocs__stack' },
    make('p', { class: 'ocs__links' }, refresh),
    tiles(document, [
      { label: say.messages_new, value: fresh },
      { label: say.messages_handled, value: handled },
    ]),
    make('h3', {}, say.messages_heading),
    messages.length
      ? make('section', { class: 'ocs__card-grid', 'aria-label': say.messages_list }, cards)
      : messageBox(document, say.no_messages),
  ));
  if (focusTarget) focusTarget.focus();
}
