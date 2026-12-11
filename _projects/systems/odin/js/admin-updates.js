// The admin page's News and events tab: a form that posts an item (POST /api/odin/updates), and
// every posted item with a button that removes it (DELETE /api/odin/updates/<id>). Only an Admin
// may post or remove. The items are the ones the News and events page shows.
// Written with the help of an AI tool (Claude Code).

import { h, messageBox } from './dom.js';
import { UPDATES_PATH, card } from './news.js';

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
// (sign in, not an Admin, no connection) and says whether it did. `notice` is a line to show
// above the form, such as "Posted."
export async function showUpdates({ document, mount, client, say, locale, refused, notice = '' }) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  const reload = (line) => showUpdates({ document, mount, client, say, locale, refused, notice: line });

  mount.replaceChildren(make('p', { role: 'status' }, say.loading));
  const answer = await client.get(`${UPDATES_PATH}?kind=all`);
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
  const status = make('p', { role: 'status' }, notice);
  const form = make('form', { class: 'ocs__card ocs__stack', 'aria-labelledby': 'odin-update-form-title' },
    make('h2', { id: 'odin-update-form-title' }, say.update_form_title),
    make('div', { class: 'ocs__grid--col2' }, fields[0], fields[2]),
    fields[1], fields[3], fields[4],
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
    if (posted.status === 201) { await reload(say.posted); return; }
    post.disabled = false;
    status.textContent = '';
    if (refused(posted, () => reload(''))) return;
    status.append(make('span', { role: 'alert' }, posted.body?.message || say.post_failed));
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

  // The posted items, each with a Remove button. The first press asks, the second removes.
  const items = answer.body.updates.map((item) => {
    const remove = make('button', { class: 'ocs__btn small', type: 'button', 'data-update': item.id }, say.remove_update);
    const problem = make('span', { role: 'alert' });
    let asked = false;
    remove.addEventListener('click', async () => {
      if (!asked) {
        asked = true;
        remove.textContent = say.remove_confirm;
        return;
      }
      remove.disabled = true;
      problem.textContent = '';
      const removed = await client.remove(`${UPDATES_PATH}/${item.id}`);
      if (removed.status === 200 || removed.status === 404) { await reload(say.removed); return; }
      remove.disabled = false;
      if (refused(removed, () => reload(''))) return;
      problem.textContent = removed.body?.message || say.remove_failed;
    });
    const shown = card(document, item, say, locale);
    shown.append(make('p', { class: 'ocs__links' }, remove, problem));
    return shown;
  });

  mount.replaceChildren(make('div', { class: 'ocs__stack ocs__stack--wide' },
    form,
    make('section', { class: 'ocs__stack', 'aria-labelledby': 'odin-update-list-title' },
      make('h2', { id: 'odin-update-list-title' }, say.updates_list),
      items.length ? items : messageBox(document, say.no_updates))));
}
