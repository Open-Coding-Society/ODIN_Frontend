import assert from 'node:assert/strict';
import { test } from 'node:test';

import { baselineWord, start, TEAM_PATH, teamCounts, tidyCode } from '../js/teams.js';
import { fakeDocument, h } from './fake-dom.mjs';

const KEYS = ['teams_title', 'team_name_label', 'team_make', 'team_code_label', 'team_invite', 'team_baselines', 'team_caption',
  'team_col_name', 'team_col_joined', 'team_col_baseline', 'team_col_last', 'team_yes', 'team_not_yet', 'team_never', 'team_empty',
  'team_remove_athlete', 'team_delete', 'team_join_title', 'team_code_input', 'team_agree', 'team_join', 'team_leave', 'team_failed', 'offline'];
const say = { ...Object.fromEntries(KEYS.map((key) => [key, key])), team_one: 'one joined', team_many: '{n} joined',
  team_baselines: '{n} with a baseline', team_joined_line: '{team} by {trainer}' };

const TEAM = { id: 1, name: 'Del Norte Football', code: 'K7QX2M', athlete_count: 2, baseline_count: 1, athletes: [
  { id: 5, name: 'Ada', uid: 'ada', joined_at: '2026-12-01T10:00:00Z', has_baseline: true, last_run: '2026-12-10T10:00:00Z' },
  { id: 6, name: 'Bo', uid: 'bo', joined_at: '2026-12-02T10:00:00Z', has_baseline: false, last_run: null },
] };

// The card with a fake backend: `answers` maps "METHOD path" to an answer; GET answers can change
async function teamsCard(answers) {
  const mount = h('div');
  const sent = [];
  const answer = (method, path, body) => { sent.push({ method, path, body }); return answers[`${method} ${path}`] ?? { status: 404, body: null }; };
  const client = { get: async (path) => answer('GET', path), post: async (path, body) => answer('POST', path, body),
    remove: async (path) => answer('DELETE', path) };
  await start({ document: fakeDocument(mount), mount, client, say });
  const settle = () => new Promise((done) => { setImmediate(done); });
  return { mount, sent, settle };
}

test('a code is tidied the way the backend tidies it', () => {
  assert.equal(tidyCode(' k7q-x2m '), 'K7QX2M');
});

test('the counts say how many joined and how many have a baseline, when the backend knows', () => {
  assert.equal(teamCounts(TEAM, say), '2 joined, 1 with a baseline');
  assert.equal(teamCounts({ athlete_count: 1, baseline_count: null }, say), 'one joined');
  assert.equal(baselineWord({ has_baseline: null }, say), '–');
});

test('a trainer sees the code, the counts and each athlete without a score, and can take one off', async () => {
  const card = await teamsCard({
    [`GET ${TEAM_PATH}`]: { status: 200, body: { trains: TEAM, joined: [] } },
    [`DELETE ${TEAM_PATH}/athletes/6`]: { status: 200, body: TEAM },
  });
  const text = card.mount.textContent;
  assert.equal(card.mount.querySelectorAll('[data-team-code]')[0].textContent, 'K7QX2M');
  assert.match(text, /2 joined, 1 with a baseline/);
  assert.match(text, /Ada[^]*?team_yes/);
  assert.match(text, /Bo[^]*?team_not_yetteam_never/);
  assert.doesNotMatch(text, /score/i);
  await card.mount.querySelectorAll('[data-remove-athlete="6"]')[0].press();
  assert.deepEqual(card.sent.at(-2), { method: 'DELETE', path: `${TEAM_PATH}/athletes/6`, body: undefined });
});

test('without a team an account can make one, and anyone can join with a code once they agree', async () => {
  const card = await teamsCard({
    [`GET ${TEAM_PATH}`]: { status: 200, body: { trains: null, joined: [{ id: 2, name: 'Club', trainer: 'Coach' }] } },
    [`POST ${TEAM_PATH}/join`]: { status: 201, body: { id: 3 } },
    [`DELETE ${TEAM_PATH}/joined/2`]: { status: 200, body: { left: 2 } },
  });
  assert.match(card.mount.textContent, /team_make/);
  assert.match(card.mount.textContent, /Club by Coach/);
  card.mount.querySelectorAll('[name="team-code"]')[0].value = 'k7q-x2m';
  card.mount.querySelectorAll('[name="team-agree"]')[0].checked = true;
  const forms = card.mount.byTag('form');
  await forms[forms.length - 1].submit();
  assert.deepEqual(card.sent.find((call) => call.method === 'POST'), { method: 'POST', path: `${TEAM_PATH}/join`, body: { code: 'K7QX2M', agree: true } });
  await card.mount.querySelectorAll('[data-leave-team="2"]')[0].press();
  assert.ok(card.sent.some((call) => call.method === 'DELETE' && call.path === `${TEAM_PATH}/joined/2`));
});

test('a refused join shows the backend\'s reason', async () => {
  const card = await teamsCard({
    [`GET ${TEAM_PATH}`]: { status: 200, body: { trains: null, joined: [] } },
    [`POST ${TEAM_PATH}/join`]: { status: 404, body: { message: 'No team has that code.' } },
  });
  const forms = card.mount.byTag('form');
  await forms[forms.length - 1].submit();
  assert.match(card.mount.textContent, /No team has that code\./);
});

test('a backend without teams shows nothing', async () => {
  const card = await teamsCard({});
  assert.equal(card.mount.textContent, '');
});
