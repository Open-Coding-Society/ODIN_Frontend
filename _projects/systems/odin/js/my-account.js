// The account page: who is signed in (GET /api/id), their saved demo runs, and log out at the end.

import { refusedText } from './account.js';
import { h, messageBox } from './dom.js';
import { start as startRecords } from './records.js';
import { start as startTeams } from './teams.js';

// The signed-in account's details, as [name, value] pairs. A detail it does not have is left out.
export function details(account, say) {
  const given = (value) => typeof value === 'string' && value.trim() !== '' && value !== '?' && value.trim().toLowerCase() !== 'unknown';
  return [[say.col_name, account.name], [say.col_uid, account.uid], [say.col_email, account.email],
    [say.col_role, account.role], [say.col_school, account.school]].filter(([, value]) => given(value));
}

// The first letter of the first and last of a name's words.
export function initials(name) {
  const parts = name.trim().split(/\s+/);
  return [parts[0], ...parts.slice(1).slice(-1)].map((part) => part[0].toUpperCase()).join('');
}

export function start(options) {
  return show(options);
}

async function show({ document, mount, client, words, routes, location = globalThis.location }) {
  const say = { ...words.common, ...words.page };
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);
  mount.replaceChildren(make('p', { class: 'odin__status', role: 'status' }, say.loading));
  const { status, body } = await client.get('/api/id');
  if (status === 401) {
    mount.replaceChildren(messageBox(document, say.sign_in_needed, { label: say.sign_in, href: routes.login }));
    return;
  }
  // Signed in, but refused: the backend refuses this account's log out too, so there is no button for it
  if (status === 403) {
    mount.replaceChildren(messageBox(document, refusedText({ body }, say), { label: say.contact_us, href: routes.contact }));
    return;
  }
  if (status !== 200 || !body?.uid) {
    mount.replaceChildren(messageBox(document, status === 0 ? say.offline : say.failed, { label: say.retry, onClick: () => location.reload() }));
    return;
  }
  const runs = make('div', { class: 'odin__app' });
  // The teams card goes under the runs, where its table has room; it stays empty with a backend that has no teams
  const teams = make('div', {});
  const logout = make('button', { class: 'ocs__btn large accent', type: 'button' }, say.logout);
  const problem = make('p', { class: 'odin__status', role: 'alert' });
  logout.addEventListener('click', async () => {
    logout.disabled = true;
    const answer = await client.remove('/api/authenticate');
    if (answer.status >= 200 && answer.status < 300) { location.href = routes.home; return; }
    logout.disabled = false;
    problem.textContent = say.logout_failed;
  });
  mount.replaceChildren(make('div', { class: 'odin__account-view-split' },
    make('div', {}, make('section', { class: 'ocs__card', 'aria-labelledby': 'odin-profile' },
      make('abbr', { class: 'ocs__avatar', title: body.name || body.uid }, initials(body.name || body.uid)),
      make('h2', { id: 'odin-profile' }, say.profile_title),
      make('dl', { class: 'ocs__facts' }, details(body, say).map(([name, value]) => make('div', {}, make('dt', {}, name), make('dd', {}, value))))),
    make('p', { class: 'ocs__links odin__logout' }, logout), problem),
    make('div', { class: 'ocs__stack' },
      make('section', { 'aria-labelledby': 'odin-runs' }, make('h2', { id: 'odin-runs' }, say.runs_title), runs), teams)));
  startRecords({ document, mount: runs, client, words: { common: words.common, page: words.page }, routes });
  startTeams({ document, mount: teams, client, say, locale: document.documentElement?.lang || undefined });
}
