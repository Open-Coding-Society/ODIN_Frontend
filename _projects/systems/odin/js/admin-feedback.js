// The admin page's feedback: the "Was this page helpful?" votes sent from the chat, from
// GET /api/odin/feedback, which only an Admin may read: the numbers, then the notes visitors left,
// newest first, a card each. The Messages and Pilot requests tabs are laid out the same way.
// Written with the help of an AI tool.

import { fill, h, messageBox, tiles, when } from './dom.js';

export const FEEDBACK_PATH = '/api/odin/feedback';


// `refused(answer)` shows the page's own message for a request that was not answered (sign in,
// not an Admin, no connection) and says whether it did.
export async function showFeedback({ document, mount, client, say, locale, refused }) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const reload = () => showFeedback({ document, mount, client, say, locale, refused });

  mount.replaceChildren(make('p', { role: 'status' }, say.loading));
  const answer = await client.get(FEEDBACK_PATH);
  if (refused(answer, reload)) return;
  if (answer.status !== 200 || !Array.isArray(answer.body?.pages) || !Array.isArray(answer.body?.notes)) {
    mount.replaceChildren(messageBox(document, say.feedback_failed, { label: say.retry, onClick: reload }));
    return;
  }
  const { pages, notes, total, limit } = answer.body;
  const refresh = make('button', { class: 'ocs__btn small accent', type: 'button' }, say.refresh);
  refresh.addEventListener('click', reload);
  const needs = pages.filter((line) => line.status === 'needs work').length;

  mount.replaceChildren(make('div', { class: 'ocs__stack' },
    make('p', { class: 'ocs__links' }, refresh),
    tiles(document, [
      { label: say.feedback_votes, value: total ?? 0 },
      { label: say.feedback_needs_work, value: needs },
      { label: say.feedback_notes, value: notes.length },
    ]),
    make('p', {}, fill(say.feedback_rule, { limit })),
    make('h3', {}, say.feedback_notes),
    notes.length === 0
      ? messageBox(document, say.feedback_no_notes)
      : make('div', { class: 'ocs__card-grid' }, notes.map((vote) => make('article', { class: 'ocs__card ocs__stack' },
        make('p', { class: 'ocs__links' },
          make('span', { class: `ocs__status-pill ${vote.helpful ? 'ocs__status-pill--good' : 'ocs__status-pill--warn'}` },
            vote.helpful ? say.vote_helpful : say.vote_not_helpful),
          make('span', {}, vote.page),
          make('span', {}, when(vote.created_at, locale))),
        make('p', {}, vote.note))))));
}
