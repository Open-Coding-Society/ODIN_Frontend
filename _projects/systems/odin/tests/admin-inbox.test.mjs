// The admin Inbox's Messages and Pilot requests tabs: what they show, the search and filter, and
// the buttons that change a message's or a request's status.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MESSAGES_PATH, showMessages, toggled } from '../js/admin-messages.js';
import { PILOTS_PATH, matchPilots, pilotCounts, pilotFacts, showPilots } from '../js/pilots.js';
import { fakeDocument, h } from './fake-dom.mjs';

const say = new Proxy({ pilot_count: '{shown} of {total}', sent_at: 'sent {date}', topic_names: { pilot: 'Pilot or trial' },
  pilot_kind_names: { school: 'High school' } }, { get: (words, key) => (key in words ? words[key] : key) });
// Runs an element's listeners for an event, as a browser would after a change
const fire = (element, type) => (element.listeners[type] ?? []).forEach((listener) => listener());
const settled = () => new Promise((done) => { setImmediate(done); });

function refusing() {
  let refusedWith = null;
  const refused = (reply) => {
    if ([401, 403].includes(reply.status)) { refusedWith = reply.status; return true; }
    return false;
  };
  return { refused, refusedWith: () => refusedWith };
}

// ---------- Pilot requests ----------

const REQUESTS = [
  { id: 3, organization: 'Check High School', name: 'Pat Lee', email: 'pat@example.com', message: 'We would like a trial.',
    status: 'new', submitted: '2026-12-10', follow_up: null, kind: 'school', athletes: 60, season: 'August' },
  { id: 2, organization: 'River Club', name: 'Sam Roe', email: 'sam@example.com', message: 'Interested.',
    status: 'contacted', submitted: '2026-12-05', follow_up: '2026-12-20', kind: null, athletes: null, season: null },
  { id: 1, organization: 'Old Clinic', name: 'Kim Day', email: 'kim@example.com', message: 'Done now.',
    status: 'closed', submitted: '2026-12-01', follow_up: null, kind: 'clinic', athletes: null, season: null },
];
const PILOTS = { requests: REQUESTS, attention: [3] };

async function pilotsTab(routes) {
  const mount = h('div');
  const sent = [];
  const client = {
    get: async (path) => routes.get(path),
    put: async (path, body) => { sent.push({ path, body }); return routes.put(path, body); },
  };
  const refusal = refusing();
  await showPilots({ document: fakeDocument(mount), mount, client, say, locale: 'en-US', refused: refusal.refused });
  await settled();
  return { mount, sent, refusedWith: refusal.refusedWith };
}

test('the pilot numbers count each status and the requests that need attention', () => {
  assert.deepEqual(pilotCounts(PILOTS), { attention: 1, new: 1, contacted: 1, closed: 1 });
});

test('the pilot filter and search pick the right requests', () => {
  assert.deepEqual(matchPilots(PILOTS, 'attention').map((row) => row.id), [3]);
  assert.deepEqual(matchPilots(PILOTS, 'all').map((row) => row.id), [3, 2, 1]);
  assert.deepEqual(matchPilots(PILOTS, 'contacted').map((row) => row.id), [2]);
  assert.deepEqual(matchPilots(PILOTS, 'all', 'river').map((row) => row.id), [2]);
  assert.deepEqual(matchPilots(PILOTS, 'all', 'KIM@').map((row) => row.id), [1]);
  assert.deepEqual(matchPilots(PILOTS, 'all', 'nobody').map((row) => row.id), []);
  // An id the backend lists for attention but no longer sends is skipped
  assert.deepEqual(matchPilots({ requests: REQUESTS, attention: [9, 3] }, 'attention').map((row) => row.id), [3]);
});

test('a request lists only the details it has', () => {
  assert.deepEqual(pilotFacts(REQUESTS[0], say, 'en-US').map(([name]) => name), ['pilot_athletes', 'pilot_season']);
  assert.deepEqual(pilotFacts(REQUESTS[1], say, 'en-US').map(([name]) => name), ['follow_up']);
  assert.deepEqual(pilotFacts(REQUESTS[2], say, 'en-US'), []);
});

test('the Pilot requests tab looks like Feedback: numbers, then a card for each request that needs attention', async () => {
  const page = await pilotsTab({ get: () => ({ status: 200, body: PILOTS }) });
  const text = page.mount.textContent;
  assert.equal(page.mount.querySelectorAll('[class="ocs__stats"]').length, 1);
  assert.equal(page.mount.querySelectorAll('[class="ocs__card-grid"]').length, 1);
  assert.equal(page.mount.querySelectorAll('[data-pilot-card]').length, 1, 'only the request that needs attention');
  for (const part of ['Check High School', 'Pat Lee', 'pat@example.com', 'We would like a trial.', 'High school', '60', 'August', '1 of 3']) {
    assert.ok(text.includes(part), `${part} is missing`);
  }
  assert.equal(page.mount.querySelectorAll('[class="ocs__status-pill ocs__status-pill--warn"]').length, 1);
  assert.equal(page.mount.byTag('details').length, 0, 'the old fold-out list is gone');
});

test('choosing All shows every request, and the search narrows it', async () => {
  const page = await pilotsTab({ get: () => ({ status: 200, body: PILOTS }) });
  const filter = page.mount.querySelectorAll('[id="odin-pilot-filter"]')[0];
  filter.value = 'all';
  fire(filter, 'change');
  assert.equal(page.mount.querySelectorAll('[data-pilot-card]').length, 3);
  const search = page.mount.querySelectorAll('[id="odin-pilot-search"]')[0];
  search.value = 'river';
  fire(search, 'input');
  assert.equal(page.mount.querySelectorAll('[data-pilot-card]').length, 1);
  assert.match(page.mount.textContent, /River Club/);
  search.value = 'nobody';
  fire(search, 'input');
  assert.match(page.mount.textContent, /pilot_no_matches/);
});

test('saving a request sends its status and follow-up, then shows the requests again', async () => {
  let requests = REQUESTS.map((row) => ({ ...row }));
  const page = await pilotsTab({
    get: () => ({ status: 200, body: { requests, attention: requests.filter((row) => row.status === 'new').map((row) => row.id) } }),
    put: (path, body) => {
      const id = Number(path.split('/').pop());
      requests = requests.map((row) => (row.id === id ? { ...row, ...body } : row));
      return { status: 200, body: requests.find((row) => row.id === id) };
    },
  });
  const status = page.mount.querySelectorAll('[data-pilot-status="3"]')[0];
  status.value = 'closed';
  fire(status, 'change');
  await page.mount.byTag('form')[0].submit();
  await settled();
  assert.deepEqual(page.sent, [{ path: `${PILOTS_PATH}/3`, body: { status: 'closed', follow_up: null } }]);
  assert.match(page.mount.textContent, /pilot_saved/);
  // Nothing needs attention now
  assert.match(page.mount.textContent, /0 of 3/);
});

test('a request that cannot be saved says why, and its button works again', async () => {
  const page = await pilotsTab({
    get: () => ({ status: 200, body: PILOTS }),
    put: () => ({ status: 400, body: { message: 'Choose a follow-up day.' } }),
  });
  await page.mount.byTag('form')[0].submit();
  await settled();
  assert.match(page.mount.textContent, /Choose a follow-up day\./);
  const save = page.mount.querySelectorAll('[data-pilot="3"]')[0];
  assert.ok(!save.disabled);
  assert.equal(save.textContent, 'save_pilot');
});

test('a refused or failed read of the pilot requests shows the page\'s message, or offers to try again', async () => {
  assert.equal((await pilotsTab({ get: () => ({ status: 403, body: null }) })).refusedWith(), 403);
  const failed = await pilotsTab({ get: () => ({ status: 500, body: null }) });
  assert.match(failed.mount.textContent, /pilot_failed/);
  assert.equal(failed.mount.byTag('button')[0].textContent, 'retry');
});

test('with no requests the tab says so', async () => {
  const page = await pilotsTab({ get: () => ({ status: 200, body: { requests: [], attention: [] } }) });
  assert.match(page.mount.textContent, /no_pilots/);
});

// ---------- Messages ----------

const MESSAGES = [
  { id: 2, name: 'Grace Hopper', email: 'hop@example.com', message: 'Can we visit?', topic: 'pilot', created_at: '2026-12-02T10:00:00Z', status: 'new', handled_at: null },
  { id: 1, name: 'Ada Lovelace', email: 'ada@example.com', message: 'Older message', topic: null, created_at: '2026-12-01T10:00:00Z', status: 'handled', handled_at: '2026-12-01T11:00:00Z' },
];

async function messagesTab(routes) {
  const mount = h('div');
  const sent = [];
  const client = {
    get: async (path) => routes.get(path),
    put: async (path, body) => { sent.push({ path, body }); return routes.put(path, body); },
  };
  const refusal = refusing();
  await showMessages({ document: fakeDocument(mount), mount, client, say, locale: 'en-US', refused: refusal.refused });
  await settled();
  return { mount, sent, refusedWith: refusal.refusedWith };
}

test('marking a message flips its status', () => {
  assert.equal(toggled('new'), 'handled');
  assert.equal(toggled('handled'), 'new');
});

test('the Messages tab looks like Feedback: numbers, a heading, then a card for each message with its topic', async () => {
  const page = await messagesTab({ get: () => ({ status: 200, body: { new_count: 1, handled_count: 1, messages: MESSAGES } }) });
  const text = page.mount.textContent;
  assert.equal(page.mount.querySelectorAll('[class="ocs__stats"]').length, 1);
  assert.equal(page.mount.querySelectorAll('[class="ocs__card-grid"]').length, 1);
  assert.equal(page.mount.querySelectorAll('[data-message-card]').length, 2);
  for (const part of ['messages_heading', 'Grace Hopper', 'hop@example.com', 'Can we visit?', 'Pilot or trial', 'status_new', 'status_handled']) {
    assert.ok(text.includes(part), `${part} is missing`);
  }
  // A message sent before topics existed says it is not sorted yet
  // (the filters name every topic, so only the cards' badges are looked at)
  assert.deepEqual(page.mount.querySelectorAll('[data-topic]').map((badge) => badge.textContent), ['Pilot or trial', 'topic_unsorted']);
});

test('pressing Mark handled sends the new status and shows the list again', async () => {
  let messages = MESSAGES.map((message) => ({ ...message }));
  const page = await messagesTab({
    get: () => ({ status: 200, body: { new_count: messages.filter((m) => m.status === 'new').length,
      handled_count: messages.filter((m) => m.status === 'handled').length, messages } }),
    put: (path, body) => {
      messages = messages.map((message) => (message.id === body.id ? { ...message, status: body.status } : message));
      return { status: 200, body: messages.find((message) => message.id === body.id) };
    },
  });
  await page.mount.querySelectorAll('[data-message="2"]')[0].press();
  await settled();
  assert.deepEqual(page.sent, [{ path: MESSAGES_PATH, body: { id: 2, status: 'handled' } }]);
  // The Status filter names every status, so only the cards' pills are looked at
  assert.equal(page.mount.querySelectorAll('[class="ocs__status-pill ocs__status-pill--warn"]').length, 0, 'the message is still new');
  assert.equal(page.mount.querySelectorAll('[data-message="2"]')[0].textContent, 'mark_new');
});

test('with no messages, or a failed read, the Messages tab says so', async () => {
  const empty = await messagesTab({ get: () => ({ status: 200, body: { new_count: 0, handled_count: 0, messages: [] } }) });
  assert.match(empty.mount.textContent, /no_messages/);
  const failed = await messagesTab({ get: () => ({ status: 500, body: null }) });
  assert.match(failed.mount.textContent, /messages_failed/);
  assert.equal((await messagesTab({ get: () => ({ status: 401, body: null }) })).refusedWith(), 401);
});
