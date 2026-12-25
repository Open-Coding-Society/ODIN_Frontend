import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addReturn, loginAddress, refusedText, showAccount } from '../js/account.js';
import { h } from './fake-dom.mjs';

// A browser location for a page of the site
function at(path) {
  const url = new URL(path, 'http://localhost:4500');
  return { href: url.href, pathname: url.pathname, search: url.search, hash: url.hash, reloads: 0, reload() { this.reloads += 1; } };
}

function header() {
  const login = h('a', { href: '/ODIN_Frontend/login', 'data-account-login': '' }, 'Login');
  const out = h('li', { 'data-account': 'signed-out' }, login);
  const name = h('summary', { 'data-account-name': '' });
  const logout = h('button', { 'data-account-logout': '' }, 'Log out');
  const admin = h('li', { 'data-account-admin': '', hidden: '' }, h('a', { href: '/ODIN_Frontend/admin/' }, 'Admin'));
  const signedIn = h('li', { 'data-account': 'signed-in', hidden: '' }, name, admin, logout);
  return { root: h('header', {}, out, signedIn), login, out, name, admin, logout, signedIn };
}

function client(answer) {
  const calls = [];
  return {
    calls,
    get: async (path) => { calls.push(['GET', path]); return answer; },
    remove: async (path) => { calls.push(['DELETE', path]); return { status: 200, body: null }; },
  };
}

test('a signed-in visitor sees their name in place of the login link', async () => {
  const parts = header();
  const backend = client({ status: 200, body: { uid: 'hop', name: 'Grace Hopper' } });
  const account = await showAccount({ root: parts.root, client: backend, location: at('/ODIN_Frontend/marketing/') });
  assert.equal(account.uid, 'hop');
  assert.deepEqual(backend.calls, [['GET', '/api/id']]);
  assert.equal(parts.out.hidden, true);
  assert.equal(parts.signedIn.hidden, false);
  assert.equal(parts.name.textContent, 'Grace Hopper');
});

test('a visitor who is not signed in, or a backend that cannot be reached, keeps the login link', async () => {
  for (const answer of [{ status: 401, body: { message: 'no token' } }, { status: 0, body: null }, { status: 200, body: null }]) {
    const parts = header();
    assert.equal(await showAccount({ root: parts.root, client: client(answer), location: at('/ODIN_Frontend/') }), null);
    assert.equal(parts.out.hidden, false);
    assert.equal(parts.signedIn.hidden, true);
  }
});

test('the admin link shows for an Admin account and for no one else', async () => {
  const shownFor = async (answer, { shownBefore = false } = {}) => {
    const parts = header();
    if (shownBefore) parts.admin.hidden = false;
    await showAccount({ root: parts.root, client: client(answer), location: at('/ODIN_Frontend/') });
    return !parts.admin.hidden;
  };
  assert.equal(await shownFor({ status: 200, body: { uid: 'toby', name: 'Thomas Edison', role: 'Admin', is_admin: true } }), true);
  assert.equal(await shownFor({ status: 200, body: { uid: 'hop', name: 'Grace Hopper', role: 'User', is_admin: false } }), false);
  // Only the backend's own yes counts: a missing answer or any other value keeps the link hidden
  assert.equal(await shownFor({ status: 200, body: { uid: 'hop', name: 'Grace Hopper' } }), false);
  assert.equal(await shownFor({ status: 200, body: { uid: 'hop', name: 'Grace Hopper', is_admin: 'true' } }), false);
  assert.equal(await shownFor({ status: 401, body: { message: 'no token' } }), false);
  assert.equal(await shownFor({ status: 0, body: null }), false);
  // An answer that names no account is no account, whatever else it says
  assert.equal(await shownFor({ status: 200, body: { is_admin: true } }), false);
  // A link left showing is hidden again: the script sets it both ways, not only to shown
  assert.equal(await shownFor({ status: 401, body: null }, { shownBefore: true }), false);
  assert.equal(await shownFor({ status: 200, body: { uid: 'hop', name: 'Grace Hopper', is_admin: false } }, { shownBefore: true }), false);
});

test('the login link brings the visitor back to the page it was clicked on', async () => {
  const parts = header();
  await showAccount({ root: parts.root, client: client({ status: 401, body: null }), location: at('/ODIN_Frontend/eye-test/?x=1') });
  assert.equal(parts.login.getAttribute('href'), '/ODIN_Frontend/login?returnTo=%2FODIN_Frontend%2Feye-test%2F%3Fx%3D1');
});

test('on the login page itself the link keeps the destination the page was opened with', () => {
  const link = h('a', { href: '/ODIN_Frontend/login' });
  addReturn(link, at('/ODIN_Frontend/login?returnTo=%2FODIN_Frontend%2F'));
  assert.equal(link.getAttribute('href'), '/ODIN_Frontend/login');
  const named = h('a', { href: '/ODIN_Frontend/login?returnTo=%2FODIN_Frontend%2Fabout%2F' });
  addReturn(named, at('/ODIN_Frontend/records/'));
  assert.equal(named.getAttribute('href'), '/ODIN_Frontend/login?returnTo=%2FODIN_Frontend%2Fabout%2F');
});

test('a login address a script writes names the page to come back to, and is left alone without a page', () => {
  assert.equal(loginAddress('/login', at('/demo/')), '/login?returnTo=%2Fdemo%2F');
  assert.equal(loginAddress('/login', undefined), '/login');
});

test('a refused account hears that it waits for an Admin, or the backend\'s own reason', () => {
  const say = { account_waiting: 'waiting', failed: 'failed' };
  assert.equal(refusedText({ body: { message: 'Account pending verification.' } }, say), 'waiting');
  assert.equal(refusedText({ body: { message: 'This account has expired.' } }, say), 'This account has expired.');
  assert.equal(refusedText({ body: null }, say), 'failed');
});

test('log out signs out with the backend and shows the same page again', async () => {
  const parts = header();
  const backend = client({ status: 200, body: { uid: 'hop', name: 'Grace Hopper' } });
  const location = at('/ODIN_Frontend/records/');
  await showAccount({ root: parts.root, client: backend, location });
  await parts.logout.press();
  assert.deepEqual(backend.calls.at(-1), ['DELETE', '/api/authenticate']);
  assert.equal(location.reloads, 1);
});
