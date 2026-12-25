// The admin page, in three sections listed down the left side, each with a count beside it; the
// chosen one shows on the right, with tabs for its parts. Everything here only an Admin may read.
//   Accounts: every account, its demo runs and how many people have signed up (GET /api/odin/admin).
//     An account still waiting for verification can be activated, through the template's own
//     POST /api/user/<uid>/verify, and an account's name opens its details and scores over time.
//   Inbox: what visitors sent: contact form messages (admin-messages.js, whose tab says how many
//     are new, "Messages (3)"), the chat's page feedback
//     (admin-feedback.js) and pilot requests (pilots.js).
//   News: the news and events ODIN posts (admin-updates.js) and the VR headlines (admin-resources.js).
// The Admin signs in with the template's own login.
// Written with the help of an AI tool.

import { loginAddress } from './account.js';
import { day, fill, h, messageBox, s, tiles, when } from './dom.js';
import { scoreChart, summary } from './records.js';
import { initials } from './my-account.js';
import { MESSAGES_PATH, showMessages } from './admin-messages.js';
import { FEEDBACK_PATH, showFeedback } from './admin-feedback.js';
import { PILOTS_PATH, showPilots } from './pilots.js';
import { showUpdates } from './admin-updates.js';
import { showResources } from './admin-resources.js';

export { PILOTS_PATH };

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

// A detail the account really has: not empty, and not the "?" or "Unknown" the template stores
// when nothing was given.
export function given(value) {
  if (value === null || value === undefined) return false;
  const text = String(value).trim();
  return text !== '' && text !== '?' && text.toLowerCase() !== 'unknown';
}

// Everything the backend sends about an account, as [name, value] pairs. A detail the account does
// not have is left out, so the page shows no "?", "Unknown" or empty rows. It never sends a password.
export function accountFacts(account, say, locale) {
  return [
    [say.col_uid, account.uid],
    given(account.email) && [say.col_email, account.email],
    given(account.role) && [say.col_role, account.role],
    given(account.school) && [say.col_school, account.school],
    [say.col_status, account.active ? say.status_active : say.status_waiting],
    account.last_verified && [say.last_verified, when(account.last_verified, locale)],
    account.signed_up_at && [say.col_signed_up, when(account.signed_up_at, locale)],
  ].filter(Boolean);
}

// The accounts that match the search (name, user ID or email) and the status filter: all, the
// ones waiting for verification, or the active ones.
export const ACCOUNT_FILTERS = ['all', 'waiting', 'active'];
export function matchAccounts(accounts, query = '', status = 'all') {
  const words = query.trim().toLowerCase();
  return accounts.filter((account) =>
    (status === 'all' || (status === 'active') === Boolean(account.active))
    && (!words || [account.name, account.uid, account.email].some((value) => given(value) && String(value).toLowerCase().includes(words))));
}

// The admin page's sections, in the order of the list, and the views (tabs) in each.
export const SECTIONS = [
  { name: 'accounts', views: ['accounts'] },
  { name: 'inbox', views: ['messages', 'feedback', 'pilots'] },
  { name: 'news', views: ['updates', 'resources'] },
];
export const VIEWS = SECTIONS.flatMap((section) => section.views);
export const sectionOf = (view) => SECTIONS.find((section) => section.views.includes(view));

// The number beside each inbox tab, from what the backend answered, or null for a part it did not
// answer: new messages, all feedback votes and the pilot requests that need attention.
export function inboxCounts({ messages, feedback, pilots }) {
  const ok = (answer) => answer?.status === 200 && answer.body && typeof answer.body === 'object';
  const number = (value) => (Number.isInteger(value) && value >= 0 ? value : null);
  return {
    messages: ok(messages) ? number(messages.body.new_count) : null,
    feedback: ok(feedback) ? number(feedback.body.total) : null,
    pilots: ok(pilots) && Array.isArray(pilots.body.attention) ? pilots.body.attention.length : null,
  };
}

// A section's number: the sum of its views' numbers that are known, or null when none is.
export function sectionCount(section, counts) {
  const known = section.views.map((view) => counts[view]).filter((value) => value !== null && value !== undefined);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
}

export function start({ document, mount: root, client, words, routes, location = globalThis.location }) {
  const say = { ...words.common, ...words.page };
  const locale = document.documentElement.lang || undefined;
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);

  // A request the backend did not answer for this visitor: not signed in, not an Admin, or no
  // connection. Shows the page's message for it and says
  // whether it did. Without an Admin signed in the message takes the place of the tabs too.
  function refused(answer, retry) {
    if (answer.status === 401) {
      root.replaceChildren(messageBox(document, say.sign_in_needed, { label: say.sign_in, href: loginAddress(routes.login, location) }));
    } else if (answer.status === 403) {
      root.replaceChildren(messageBox(document, say.forbidden));
    } else if (answer.status === 0) {
      mount.replaceChildren(messageBox(document, say.offline, { label: say.retry, onClick: retry }));
    } else {
      return false;
    }
    return true;
  }

  // A number beside a section or a tab, empty until the backend has said it
  const counter = () => make('span', { class: 'ocs__status-pill ocs__status-pill--neutral odin__admin-count', hidden: true });
  const counters = {};
  const tabNames = {};
  function setCount(key, value) {
    // The Messages tab says its number in its name, "Messages (3)", and just "Messages" at 0
    if (key === 'messages') {
      tabNames.messages.textContent = value ? fill(say.tab_messages_count, { count: value }) : say.tab_messages;
      return;
    }
    const element = counters[key];
    if (!element) return;
    element.hidden = value === null || value === undefined;
    element.textContent = element.hidden ? '' : String(value);
  }
  // The inbox's last numbers, so one that changes on its own (the messages, after an action)
  // updates the section's number too
  const inbox = { messages: null, feedback: null, pilots: null };
  function setInbox(counts) {
    Object.assign(inbox, counts);
    for (const [view, value] of Object.entries(counts)) setCount(view, value);
    setCount('section-inbox', sectionCount(sectionOf('messages'), inbox));
  }

  // The sections down the left side
  const sectionButtons = SECTIONS.map((section) => {
    counters[`section-${section.name}`] = counter();
    const button = make('button', { class: 'odin__admin-nav-btn', type: 'button', 'data-section': section.name },
      make('span', {}, say[`nav_${section.name}`]), counters[`section-${section.name}`]);
    button.addEventListener('click', () => choose(section.views[0]));
    return button;
  });
  const nav = make('nav', { class: 'odin__admin-nav', 'aria-label': say.tabs_label }, sectionButtons);

  // The chosen section on the right: its name, the tabs for its parts, and the panel that shows the
  // chosen one. The OCS tab bar marks the chosen tab with the active, text-blue-500 and
  // border-blue-500 tokens.
  const heading = make('h2', { class: 'odin__admin-title', id: 'odin-admin-title' });
  const mount = make('div', { class: 'ocs__tabs-panels odin__admin-panel', id: 'odin-admin-panel', role: 'tabpanel', tabindex: '-1' });
  const tabs = VIEWS.map((view) => {
    counters[view] = counter();
    tabNames[view] = make('span', {}, say[`tab_${view}`]);
    return make('button', {
      class: 'ocs__tabs-btn', type: 'button', role: 'tab', id: `odin-admin-tab-${view}`,
      'aria-controls': 'odin-admin-panel', 'data-view': view,
    }, tabNames[view], view === 'messages' ? null : counters[view]);
  });
  const tabList = make('div', { class: 'ocs__tabs-list', role: 'tablist', 'aria-labelledby': 'odin-admin-title' }, tabs);
  const show = {
    accounts: load,
    messages: () => showMessages({ document, mount, client, say, locale, refused,
      onCount: (count) => setInbox({ messages: Number.isInteger(count) && count >= 0 ? count : null }) }),
    feedback: () => showFeedback({ document, mount, client, say, locale, refused }),
    pilots: () => showPilots({ document, mount, client, say, locale, refused }),
    updates: () => showUpdates({ document, mount, client, say, locale, refused,
      isShown: () => mount.getAttribute('aria-labelledby') === 'odin-admin-tab-updates' }),
    resources: () => showResources({ document, mount, client, say, refused,
      isShown: () => mount.getAttribute('aria-labelledby') === 'odin-admin-tab-resources' }),
  };

  // The inbox's numbers, asked for again each time a section is chosen. A part the backend does
  // not have, or cannot answer, gets no number.
  async function countInbox() {
    const [messages, feedback, pilots] = await Promise.all([client.get(MESSAGES_PATH), client.get(FEEDBACK_PATH), client.get(PILOTS_PATH)]);
    setInbox(inboxCounts({ messages, feedback, pilots }));
  }

  function choose(view) {
    const section = sectionOf(view);
    for (const button of sectionButtons) {
      if (button.getAttribute('data-section') === section.name) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    heading.textContent = say[`nav_${section.name}`];
    for (const tab of tabs) {
      const chosen = tab.getAttribute('data-view') === view;
      tab.hidden = !section.views.includes(tab.getAttribute('data-view'));
      tab.setAttribute('aria-selected', chosen ? 'true' : 'false');
      tab.setAttribute('class', chosen ? 'ocs__tabs-btn active text-blue-500 border-blue-500' : 'ocs__tabs-btn');
    }
    // A section with one part needs no tabs
    tabList.hidden = section.views.length < 2;
    mount.setAttribute('aria-labelledby', `odin-admin-tab-${view}`);
    countInbox();
    return show[view]();
  }
  for (const tab of tabs) tab.addEventListener('click', () => choose(tab.getAttribute('data-view')));
  root.replaceChildren(make('div', { class: 'odin__admin' },
    nav,
    make('section', { class: 'odin__admin-main', 'aria-labelledby': 'odin-admin-title' },
      heading,
      make('div', { class: 'ocs__tabs' }, tabList),
      mount)));

  // The button on an account's card that opens everything about the account
  function openButton(account) {
    const button = make('button', { class: 'ocs__btn small accent', type: 'button', 'aria-label': fill(say.open_account, { name: account.name }) }, say.open_details);
    button.addEventListener('click', () => showAccount(account));
    return button;
  }

  // One account as a card, laid out like the News items: who it is, its status, the details it
  // has, and its buttons
  function accountCard(account) {
    const titleId = `odin-account-${account.uid}`;
    const facts = [
      given(account.email) && [say.col_email, account.email],
      given(account.school) && [say.col_school, account.school],
      account.signed_up_at && [say.col_signed_up, when(account.signed_up_at, locale)],
      [say.col_runs, String(account.run_count ?? 0)],
      account.latest_score !== null && account.latest_score !== undefined && [say.col_latest, `${account.latest_score}${say.score_unit}`],
    ].filter(Boolean);
    return make('article', { class: 'ocs__card odin__account-card', 'aria-labelledby': titleId, 'data-account': account.uid },
      make('div', { class: 'odin__account-card-head' },
        make('abbr', { class: 'ocs__avatar', title: account.name }, initials(account.name || account.uid)),
        make('div', {},
          make('h3', { id: titleId }, account.name),
          make('p', { class: 'odin__account-card-uid' }, given(account.role) ? `${account.uid} · ${account.role}` : account.uid))),
      make('p', { class: 'ocs__links' },
        make('span', { class: `ocs__status-pill ${account.active ? 'ocs__status-pill--good' : 'ocs__status-pill--warn'}` },
          account.active ? say.status_active : say.status_waiting)),
      make('dl', { class: 'ocs__facts' }, facts.map(([name, value]) => make('div', {}, make('dt', {}, name), make('dd', {}, value)))),
      make('p', { class: 'ocs__links' }, openButton(account), account.active ? null : activateButton(account)));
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

  // Activate, for an account still waiting for verification
  function activateButton(account) {
    const button = make('button', { class: 'ocs__btn small', type: 'button' }, say.activate);
    const problem = make('span', { role: 'alert' });
    button.addEventListener('click', async () => {
      button.disabled = true;
      problem.textContent = '';
      const answer = await client.post(`/api/user/${encodeURIComponent(account.uid)}/verify`);
      if (answer.status === 200) { load(); return; }
      button.disabled = false;
      problem.textContent = answer.body?.message || fill(say.activate_failed, { uid: account.uid });
    });
    return make('span', { class: 'odin__status-cell' }, button, problem);
  }

  async function load() {
    mount.replaceChildren(make('p', { class: 'odin__status', role: 'status' }, say.loading));
    const answer = await client.get('/api/odin/admin');
    if (answer.status === 401) {
      root.replaceChildren(messageBox(document, say.sign_in_needed, { label: say.sign_in, href: loginAddress(routes.login, location) }));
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
    setCount('section-accounts', data.account_count);
    const refresh = make('button', { class: 'ocs__btn small accent', type: 'button' }, say.refresh);
    refresh.addEventListener('click', load);
    const latest = data.signups.latest.length
      ? make('ul', { class: 'odin__plain-list' }, data.signups.latest.map((row) => make('li', {},
        make('strong', {}, row.name), ` · ${row.uid}`, make('br', {}), make('small', {}, when(row.signed_up_at, locale)))))
      : make('p', {}, say.no_signups);

    // Every account as a card, with a search and a status filter above them
    const search = make('input', { class: 'ocs__input', type: 'search', id: 'odin-account-search' });
    const filter = make('select', { class: 'ocs__input', id: 'odin-account-filter' },
      ACCOUNT_FILTERS.map((value) => make('option', { value }, say[`account_filter_${value}`])));
    const count = make('p', { role: 'status' });
    const cards = make('div', { class: 'ocs__card-grid' });
    function render() {
      const shown = matchAccounts(data.accounts, search.value, filter.value);
      count.textContent = fill(say.account_count, { shown: shown.length, total: data.accounts.length });
      cards.replaceChildren(...(shown.length ? shown.map(accountCard) : [messageBox(document, say.no_account_matches)]));
    }
    search.addEventListener('input', render);
    filter.addEventListener('change', render);
    render();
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
      make('section', { class: 'ocs__stack', 'aria-labelledby': 'odin-account-list-title' },
        make('h2', { id: 'odin-account-list-title' }, say.table_caption),
        make('div', { class: 'odin__admin-tools' },
          make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: 'odin-account-search' }, say.account_search), search),
          make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: 'odin-account-filter' }, say.account_filter), filter)),
        count,
        cards),
    );
  }

  choose('accounts');
}
