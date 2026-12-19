// The admin page's News and events tab: a form that posts an item (POST /api/odin/updates), and
// every posted item with a button that removes it (DELETE /api/odin/updates/<id>). Only an Admin
// may post or remove. The items are the ones the News and events page shows. Like the Inbox tabs,
// the numbers come first, then the form, then the items as cards side by side, the coming ones
// first and the past ones under them.
// Written with the help of an AI tool (Claude Code).

import { fill, h, messageBox, tiles } from './dom.js';
import { UPDATES_PATH, icon, longDay, split } from './news.js';

// The form's fields, in order. `max` matches the backend's limit (model/odin_update.py). The
// link and the summary may be left empty.
export const FIELDS = [
  { key: 'kind', type: 'select', options: ['event', 'press', 'news'], required: true },
  { key: 'title', type: 'text', max: 120, required: true },
  { key: 'day', type: 'date', required: true },
  { key: 'link', type: 'url', max: 500 },
  { key: 'summary', type: 'textarea', max: 300 },
];

// What the Admin typed, with the spaces around each value taken off.
export function formValues(controls) {
  return Object.fromEntries(FIELDS.map(({ key }) => [key, String(controls[key].value ?? '').trim()]));
}

// `refused(answer, retry)` shows the admin page's own message for a request that was not answered
// (sign in, not an Admin, no connection) and says whether it did. `isShown()` says whether this tab
// is still the one on screen, so an answer that comes after the Admin opened another tab does not
// draw over it. `notice` is a line to show under the form, such as "Posted."
export async function showUpdates({ document, mount, client, say, locale, refused, isShown = () => true, notice = '' }) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const reload = (line) => showUpdates({ document, mount, client, say, locale, refused, isShown, notice: line });

  mount.replaceChildren(make('p', { role: 'status' }, say.loading));
  const answer = await client.get(`${UPDATES_PATH}?kind=all`);
  if (!isShown()) return;
  if (refused(answer, () => reload(''))) return;
  if (answer.status !== 200 || !Array.isArray(answer.body?.updates)) {
    mount.replaceChildren(messageBox(document, say.updates_failed, { label: say.retry, onClick: () => reload('') }));
    return;
  }

  // The form
  const controls = {};
  const problems = {};
  const fields = FIELDS.map(({ key, type, max, options, required }) => {
    const id = `odin-update-${key}`;
    const attributes = { class: 'ocs__input', id, name: key, required, maxlength: max, 'aria-describedby': `${id}-problem` };
    if (type === 'select') {
      controls[key] = make('select', attributes, options.map((value) => make('option', { value }, say[`kind_${value}`])));
    } else if (type === 'textarea') {
      controls[key] = make('textarea', { ...attributes, rows: 3 });
    } else {
      controls[key] = make('input', { ...attributes, type });
    }
    problems[key] = make('small', { id: `${id}-problem`, hidden: true });
    return make('div', { class: 'ocs__field' },
      make('label', { class: 'ocs__label', for: id }, say[`label_${key}`]), controls[key], problems[key]);
  });
  const post = make('button', { class: 'ocs__btn medium accent fill', type: 'submit' }, say.post_update);
  const status = make('p', { role: 'status', tabindex: '-1' }, notice);
  const form = make('form', { class: 'ocs__card ocs__stack', 'aria-labelledby': 'odin-update-form-title' },
    make('h2', { id: 'odin-update-form-title' }, say.update_form_title),
    make('div', { class: 'ocs__grid--col2' }, fields[0], fields[2]),
    make('div', { class: 'ocs__grid--col2' }, fields[1], fields[3]),
    fields[4],
    make('p', { class: 'ocs__links' }, post),
    status);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (post.disabled) return;
    for (const { key } of FIELDS) {
      problems[key].hidden = true;
      problems[key].textContent = '';
      controls[key].removeAttribute('aria-invalid');
    }
    post.disabled = true;
    status.textContent = say.posting;
    const posted = await client.post(UPDATES_PATH, formValues(controls));
    if (!isShown()) return;
    if (posted.status === 201) { await reload(say.posted); return; }
    post.disabled = false;
    status.textContent = '';
    // With no connection the form stays, so what was typed is not lost
    if (posted.status !== 0 && refused(posted, () => reload(''))) return;
    status.append(make('span', { role: 'alert' }, posted.status === 0 ? say.offline : posted.body?.message || say.post_failed));
    // The backend names each field it could not take, with what is wrong with it
    const errors = posted.status === 400 && posted.body?.errors ? posted.body.errors : {};
    let first = null;
    for (const { key } of FIELDS) {
      if (!Object.hasOwn(errors, key)) continue;
      problems[key].textContent = `${say[`label_${key}`]} ${errors[key]}.`;
      problems[key].hidden = false;
      controls[key].setAttribute('aria-invalid', 'true');
      first ??= controls[key];
    }
    if (first) first.focus();
  });

  // The posted items, each with a Remove button. Pressing it asks first: Cancel takes the place of
  // Remove, so a double press cannot remove anything, and "Yes, remove" sits beside it.
  const items = answer.body.updates.map((item) => {
    const remove = make('button', { class: 'ocs__btn small', type: 'button', 'data-update': item.id }, say.remove_update);
    const cancel = make('button', { class: 'ocs__btn small', type: 'button' }, say.remove_cancel);
    const yes = make('button', { class: 'ocs__btn small accent', type: 'button', 'data-remove': item.id }, say.remove_yes);
    const problem = make('span', { role: 'alert' });
    const row = make('p', { class: 'ocs__links' }, remove, problem);
    remove.addEventListener('click', () => {
      problem.textContent = '';
      row.replaceChildren(cancel, yes, problem);
      cancel.focus();
    });
    cancel.addEventListener('click', () => {
      row.replaceChildren(remove, problem);
      remove.focus();
    });
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      cancel.disabled = true;
      const removed = await client.remove(`${UPDATES_PATH}/${item.id}`);
      if (!isShown()) return;
      // An item someone else already removed is gone too
      if (removed.status === 200 || removed.status === 404) { await reload(say.removed); return; }
      yes.disabled = false;
      cancel.disabled = false;
      if (removed.status !== 0 && refused(removed, () => reload(''))) return;
      problem.textContent = removed.status === 0 ? say.offline : removed.body?.message || say.remove_failed;
    });
    // One card: its kind and date on one line (no second calendar badge), its title, summary and
    // link, and the Remove button at the bottom
    const titleId = `odin-update-${item.id}`;
    const link = typeof item.link === 'string' && item.link.startsWith('https://') ? item.link : null;
    return make('article', { class: 'ocs__card ocs__stack', 'aria-labelledby': titleId, 'data-day': item.day },
      make('p', { class: 'ocs__links' },
        make('span', { class: 'ocs__status-pill ocs__status-pill--neutral' }, icon(document, item.kind), ' ', say[`kind_${item.kind}`] ?? item.kind),
        make('time', { datetime: item.day }, longDay(item.day, locale))),
      make('h3', { id: titleId }, item.title),
      item.summary && make('p', {}, item.summary),
      link && make('p', {}, make('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, say.open_link)),
      row);
  });

  // The coming items, then the past ones, each a heading over its cards
  const today = answer.body.today || new Date().toISOString().slice(0, 10);
  const { coming, earlier } = split(answer.body.updates, today);
  const byId = new Map(answer.body.updates.map((item, index) => [item.id, items[index]]));
  const group = (id, title, list) => (list.length
    ? make('section', { class: 'ocs__stack', 'aria-labelledby': id },
      make('h2', { id }, fill(title, { n: list.length })),
      make('div', { class: 'ocs__card-grid' }, list.map((item) => byId.get(item.id))))
    : null);

  mount.replaceChildren(make('div', { class: 'ocs__stack ocs__stack--wide' },
    tiles(document, [
      { label: say.updates_coming, value: coming.length },
      { label: say.updates_past, value: earlier.length },
      { label: say.updates_total, value: answer.body.updates.length },
    ]),
    form,
    items.length
      ? make('div', { class: 'ocs__stack', 'aria-label': say.updates_list },
        group('odin-update-coming', say.updates_coming_title, coming),
        group('odin-update-past', say.updates_past_title, earlier))
      : messageBox(document, say.no_updates)));
  // After a post or a remove, the keyboard and a screen reader land on the line that says so
  if (notice) status.focus();
}
