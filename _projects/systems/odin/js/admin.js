import { showPilots } from './pilots.js';
// The admin page, in three tabs. Accounts: every account, its demo runs and how many people have
// signed up (GET /api/odin/admin, which only an Admin may read). An account still waiting for
// verification can be activated here, through the template's own POST /api/user/<uid>/verify. An
// account's name opens everything about it: its details, its figures and its scores over time. Messages: what
// visitors sent from the contact form (admin-messages.js). Site content: the words every page
// shows, edited in place (admin-content.js). The Admin signs in with the template's own login.

import { day, fill, h, messageBox, s, table, tiles, when } from './dom.js';
import { scoreChart, summary } from './records.js';
import { showMessages } from './admin-messages.js';
import { showContent } from './admin-content.js';
import { showUpdates } from './admin-updates.js';

// The sign-ups chart's geometry, and each day's bar: one series, so one colour, from a zero line.
export const CHART = { width: 640, height: 200, left: 28, right: 8, top: 12, bottom: 28, gap: 2 };

export function signupBars(days, chart = CHART) {
  const most = Math.max(1, ...days.map((entry) => entry.count));
  const span = chart.width - chart.left - chart.right;
  const rise = chart.height - chart.top - chart.bottom;
  const slot = days.length ? span / days.length : span;
  return days.map((entry, index) => {
    const height = rise * (entry.count / most);
    return { ...entry, x: chart.left + index * slot + chart.gap / 2, width: Math.max(1, slot - chart.gap), y: chart.top + rise - height, height };
  });
}

function signupChart(document, days, say, locale) {
  const svg = (tag, attributes, ...children) => s(document, tag, attributes, ...children);
  const bars = signupBars(days);
  const most = Math.max(1, ...days.map((entry) => entry.count));
  const base = CHART.height - CHART.bottom;
  const marks = bars.map((bar, index) => {
    const label = fill(say.chart_bar, { date: day(bar.date, locale), count: bar.count });
    // Every other day is named under the axis, so the names do not run into each other
    const name = index % 2 === 0 || index === bars.length - 1
      ? svg('text', { class: 'odin__chart-axis', x: bar.x + bar.width / 2, y: base + 18, 'text-anchor': 'middle' }, day(bar.date, locale))
      : null;
    return svg('g', { class: 'odin__chart-mark', tabindex: '0', role: 'img', 'aria-label': label },
      svg('title', {}, label),
      svg('rect', { class: 'odin__chart-hit', x: bar.x, y: CHART.top, width: bar.width, height: base - CHART.top }),
      bar.count > 0 ? svg('rect', { class: 'odin__chart-bar', x: bar.x, y: bar.y, width: bar.width, height: bar.height, rx: 2 }) : null,
      name);
  });
  return h(document, 'figure', { class: 'odin__chart' },
    h(document, 'figcaption', {}, say.chart_title),
    svg('svg', { viewBox: `0 0 ${CHART.width} ${CHART.height}`, role: 'group', 'aria-label': say.chart_title },
      svg('g', { class: 'odin__chart-grid' },
        svg('line', { x1: CHART.left, x2: CHART.width - CHART.right, y1: base, y2: base }),
        svg('text', { x: CHART.left - 6, y: base, 'text-anchor': 'end', 'dominant-baseline': 'middle' }, 0),
        svg('line', { x1: CHART.left, x2: CHART.width - CHART.right, y1: CHART.top, y2: CHART.top }),
        svg('text', { x: CHART.left - 6, y: CHART.top, 'text-anchor': 'end', 'dominant-baseline': 'middle' }, most)),
      marks));
}

// Everything the backend sends about an account, as [name, value] pairs. It never sends a password.
export function accountFacts(account, say, locale) {
  const given = (value) => (value === null || value === undefined || value === '' || value === '?' ? say.not_given : value);
  return [
    [say.col_uid, account.uid],
    [say.col_email, given(account.email)],
    [say.col_role, given(account.role)],
    [say.col_school, given(account.school)],
    [say.col_status, account.active ? say.status_active : say.status_waiting],
    [say.last_verified, account.last_verified ? when(account.last_verified, locale) : say.not_given],
    [say.col_signed_up, account.signed_up_at ? when(account.signed_up_at, locale) : say.before_tracking],
  ];
}

// The admin page's views, in the order of its tabs.
export const VIEWS = ['accounts', 'messages', 'content', 'pilots', 'updates'];

export function start({ document, mount: root, client, words, routes }) {
  const say = { ...words.common, ...words.page };
  const locale = document.documentElement.lang || undefined;
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);

  // A request the backend did not answer for this visitor: not signed in, not an Admin, or no
  // connection. Shows the page's message for it and says
  // whether it did. Without an Admin signed in the message takes the place of the tabs too.
  function refused(answer, retry) {
    if (answer.status === 401) {
      root.replaceChildren(messageBox(document, say.sign_in_needed, { label: say.sign_in, href: routes.login }));
    } else if (answer.status === 403) {
      root.replaceChildren(messageBox(document, say.forbidden));
    } else if (answer.status === 0) {
      mount.replaceChildren(messageBox(document, say.offline, { label: say.retry, onClick: retry }));
    } else {
      return false;
    }
    return true;
  }

  // The tabs that switch between the views, and the panel that shows the chosen one. The OCS
  // tab bar marks the chosen tab with the active, text-blue-500 and border-blue-500 tokens.
  const mount = make('div', { class: 'ocs__tabs-panels', id: 'odin-admin-panel', role: 'tabpanel', tabindex: '-1' });
  const tabs = VIEWS.map((view) => make('button', {
    class: 'ocs__tabs-btn', type: 'button', role: 'tab', id: `odin-admin-tab-${view}`,
    'aria-controls': 'odin-admin-panel', 'data-view': view,
  }, say[`tab_${view}`]));
  const show = {
    accounts: load,
    messages: () => showMessages({ document, mount, client, say, locale, refused }),
    pilots: () => {
      const panel = make('div', { class: 'ocs__stack' });
      mount.replaceChildren(panel);
      return showPilots({ document, panel, client, say });
    },
    content: () => showContent({ document, mount, client, say, refused }),
    updates: () => showUpdates({ document, mount, client, say, locale, refused,
      isShown: () => mount.getAttribute('aria-labelledby') === 'odin-admin-tab-updates' }),
  };
  function choose(view) {
    for (const tab of tabs) {
      const chosen = tab.getAttribute('data-view') === view;
      tab.setAttribute('aria-selected', chosen ? 'true' : 'false');
      tab.setAttribute('class', chosen ? 'ocs__tabs-btn active text-blue-500 border-blue-500' : 'ocs__tabs-btn');
    }
    mount.setAttribute('aria-labelledby', `odin-admin-tab-${view}`);
    return show[view]();
  }
  for (const tab of tabs) tab.addEventListener('click', () => choose(tab.getAttribute('data-view')));
  root.replaceChildren(
    make('div', { class: 'ocs__tabs' }, make('div', { class: 'ocs__tabs-list', role: 'tablist', 'aria-label': say.tabs_label }, tabs)),
    mount);

  // An account's name in the table, as a button that opens everything about the account
  function nameCell(account) {
    const button = make('button', { class: 'ocs__btn small accent', type: 'button', 'aria-label': fill(say.open_account, { name: account.name }) }, account.name);
    button.addEventListener('click', () => showAccount(account));
    return button;
  }

  // One account: its details, its figures, and its scores over time. All of it
  // came from GET /api/odin/admin, which the backend answers for an Admin alone.
  function showAccount(account) {
    const back = make('button', { class: 'ocs__btn medium accent', type: 'button' }, say.back);
    back.addEventListener('click', load);
    const title = make('h2', { id: 'odin-account-title', tabindex: '-1' }, account.name);
    const { runs } = account;
    const figures = summary(runs);
    const parts = figures === null ? [messageBox(document, say.no_runs)] : [
      tiles(document, [
        { label: say.account_runs, value: figures.count },
        { label: say.col_latest, value: `${figures.latest}${say.score_unit}` },
        { label: say.best, value: `${figures.best}${say.score_unit}` },
        { label: say.average, value: `${figures.average}${say.score_unit}` },
      ]),
      scoreChart(document, runs, { ...say, chart_title: say.account_chart_title }, locale),
    ];
    mount.replaceChildren(
      make('p', { class: 'ocs__links' }, back),
      make('section', { class: 'ocs__stack ocs__stack--wide odin__account-view', 'aria-labelledby': 'odin-account-title' },
        title,
        make('dl', { class: 'ocs__facts' }, accountFacts(account, say, locale).map(([name, value]) =>
          make('div', {}, make('dt', {}, name), make('dd', {}, value)))),
        ...parts));
    title.focus();
  }

  function statusCell(account) {
    if (account.active) return say.status_active;
    const button = make('button', { class: 'ocs__btn small accent', type: 'button' }, say.activate);
    const cell = make('span', { class: 'odin__status-cell' }, say.status_waiting, ' ', button);
    button.addEventListener('click', async () => {
      button.disabled = true;
      const answer = await client.post(`/api/user/${encodeURIComponent(account.uid)}/verify`);
      if (answer.status === 200) { load(); return; }
      button.disabled = false;
      cell.append(' ', make('span', { role: 'alert' }, answer.body?.message || fill(say.activate_failed, { uid: account.uid })));
    });
    return cell;
  }

  async function load() {
    mount.replaceChildren(make('p', { class: 'odin__status', role: 'status' }, say.loading));
    const answer = await client.get('/api/odin/admin');
    if (answer.status === 401) {
      root.replaceChildren(messageBox(document, say.sign_in_needed, { label: say.sign_in, href: routes.login }));
      return;
    }
    if (answer.status === 403) {
      root.replaceChildren(messageBox(document, say.forbidden));
      return;
    }
    if (answer.status !== 200 || !Array.isArray(answer.body?.accounts)) {
      mount.replaceChildren(messageBox(document, answer.status === 0 ? say.offline : say.failed, { label: say.retry, onClick: load }));
      return;
    }
    const data = answer.body;
    const refresh = make('button', { class: 'ocs__btn small accent', type: 'button' }, say.refresh);
    refresh.addEventListener('click', load);
    const latest = data.signups.latest.length
      ? make('ul', { class: 'odin__plain-list' }, data.signups.latest.map((row) => make('li', {}, `${row.name} (${row.uid}), ${row.role} · ${when(row.signed_up_at, locale)}`)))
      : make('p', {}, say.no_signups);
    mount.replaceChildren(
      make('p', { class: 'ocs__links' }, refresh),
      tiles(document, [
        { label: say.accounts, value: data.account_count },
        { label: say.active, value: data.active_count },
        { label: say.signups_total, value: data.signups.total },
        { label: say.signups_week, value: data.signups.last_7_days },
        { label: say.runs, value: data.run_count },
      ]),
      make('div', { class: 'odin__pair' },
        signupChart(document, data.signups.by_day, say, locale),
        make('section', { class: 'ocs__card', 'aria-labelledby': 'odin-latest-signups' },
          make('h2', { id: 'odin-latest-signups' }, say.latest_signups), latest)),
      table(document, say.table_caption,
        [say.col_name, say.col_uid, say.col_email, say.col_role, say.col_school, say.col_status, say.col_signed_up, say.col_runs, say.col_latest],
        data.accounts.map((account) => [
          nameCell(account), account.uid, account.email ?? '', account.role, account.school ?? '', statusCell(account),
          account.signed_up_at ? when(account.signed_up_at, locale) : say.before_tracking,
          account.run_count, account.latest_score === null ? '' : `${account.latest_score}${say.score_unit}`,
        ])),
    );
  }

  choose('accounts');
}
