import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { CHAT_PATH, FEEDBACK_PATH, LEAVE_DELAY, problemText, startChat } from '../js/chat.js';
import { fakeDocument, focus, h } from './fake-dom.mjs';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');

// Each word is its own name, so a test can look for it
const WORDS = ['label', 'open', 'close', 'title', 'log_label', 'you', 'bot', 'question_label', 'placeholder', 'send', 'thinking',
  'suggestions_label', 'notice', 'failed', 'offline', 'feedback', 'feedback_question', 'answer_yes', 'answer_no', 'note_label', 'note_hint',
  'feedback_send', 'feedback_pick', 'sending', 'feedback_thanks', 'feedback_failed', 'back'];
const say = Object.fromEntries(WORDS.map((key) => [key, key]));
say.read_more = 'more: {page}';

const GREETING = { status: 200, body: { greeting: 'Hi there', suggestions: ['What is ODIN?', 'Is ODIN FDA approved?'] } };
const ROUTES = { product: '/product/', contact: '/contact/' };
const settled = () => new Promise((done) => { setImmediate(done); });
const waited = (ms) => new Promise((done) => { setTimeout(done, ms); });

// The chat with a fake backend. `answers` maps "GET /api/odin/chat" and the like to an answer, or
// to a function of the body sent. `sent` lists each request.
async function chat(answers, { page = 'home' } = {}) {
  const mount = h('aside', { hidden: '' });
  const sent = [];
  const reply = (key, body) => {
    sent.push({ key, body });
    const answer = answers[key];
    return typeof answer === 'function' ? answer(body) : answer ?? { status: 0, body: null };
  };
  const client = { get: async (path) => reply(`GET ${path}`), post: async (path, body) => reply(`POST ${path}`, body) };
  const started = await startChat({ document: fakeDocument(mount), mount, client, words: say, page, routes: ROUTES });
  const buttons = () => mount.byTag('button');
  const button = (text) => buttons().find((b) => b.textContent.includes(text));
  // The chat icon has no words of its own, only its label
  const launcher = () => buttons().find((b) => b.getAttribute('aria-controls') === 'odin-chat-panel');
  const [panel] = mount.querySelectorAll('[id="odin-chat-panel"]');
  const [log] = mount.querySelectorAll('[role="log"]');
  const lines = () => (log ? log.byTag('p').map((line) => line.textContent) : []);
  const ask = async (question) => {
    mount.querySelectorAll('[id="odin-chat-question"]')[0].value = question;
    await mount.byTag('form')[0].submit();
    await settled();
  };
  // The mouse, or a finger, coming onto or leaving an element
  const pointer = (element, type, pointerType = 'mouse') => (element.listeners[type] ?? []).forEach((listener) => listener({ pointerType }));
  return { mount, sent, started, button, buttons, launcher, panel, pointer, lines, ask };
}

test('resting the mouse on the icon shows the chat as a preview, and leaving it puts the preview away', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING });
  const { panel, mount } = page;
  const launcher = page.launcher();
  assert.equal(mount.getAttribute('data-chat'), 'shut');
  page.pointer(launcher, 'pointerenter');
  page.pointer(mount, 'pointerenter');
  assert.equal(panel.hidden, false, 'the preview does not show');
  assert.equal(mount.getAttribute('data-chat'), 'preview');
  assert.equal(launcher.getAttribute('aria-expanded'), 'false', 'a preview is not an open chat');
  assert.ok(page.lines()[0].includes('Hi there'));
  page.pointer(mount, 'pointerleave');
  assert.equal(panel.hidden, false, 'the preview goes before the mouse can reach it');
  await waited(LEAVE_DELAY + 50);
  assert.ok(panel.hidden, 'the preview stays after the mouse left');
  assert.equal(mount.getAttribute('data-chat'), 'shut');
});

test('moving from the icon on to the preview keeps it, and a question can be sent there without a click', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING, [`POST ${CHAT_PATH}`]: { status: 200, body: { answer: 'A headset test', topic: 'what', page: null, suggestions: [] } } });
  const { panel, mount } = page;
  page.pointer(page.launcher(), 'pointerenter');
  page.pointer(mount, 'pointerenter');
  // Crossing the gap between the icon and the preview leaves both for a moment
  page.pointer(mount, 'pointerleave');
  page.pointer(mount, 'pointerenter');
  await waited(LEAVE_DELAY + 50);
  assert.equal(panel.hidden, false, 'the preview went while the mouse was on it');
  await page.ask('What is ODIN?');
  assert.ok(page.lines().some((line) => line.includes('A headset test')));
  assert.equal(mount.getAttribute('data-chat'), 'preview');
});

test('clicking the icon opens the chat and keeps it open, and clicking again closes it', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING });
  const { panel, mount } = page;
  const launcher = page.launcher();
  page.pointer(launcher, 'pointerenter');
  await launcher.press();
  assert.equal(mount.getAttribute('data-chat'), 'open');
  assert.equal(launcher.getAttribute('aria-expanded'), 'true');
  page.pointer(mount, 'pointerleave');
  await waited(LEAVE_DELAY + 50);
  assert.equal(panel.hidden, false, 'an open chat went when the mouse left');
  await launcher.press();
  assert.ok(panel.hidden);
  assert.equal(focus.element, launcher);
});

test('a finger on a touch screen gets no preview: a tap opens the chat', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING });
  const launcher = page.launcher();
  page.pointer(launcher, 'pointerenter', 'touch');
  assert.ok(page.panel.hidden, 'a touch showed the preview');
  await launcher.press();
  assert.equal(page.mount.getAttribute('data-chat'), 'open');
  page.pointer(page.mount, 'pointerleave', 'touch');
  await waited(LEAVE_DELAY + 50);
  assert.equal(page.panel.hidden, false);
});

test('a backend without the chat, or no connection, leaves the page as it was', async () => {
  for (const answer of [{ status: 404, body: { message: 'not found' } }, { status: 0, body: null }, { status: 200, body: {} }]) {
    const page = await chat({ [`GET ${CHAT_PATH}`]: answer });
    assert.equal(page.started, false);
    assert.ok(page.mount.hidden, 'the chat shows without its greeting');
    assert.equal(page.mount.children.length, 0);
  }
});

test('the chat starts as a button in the corner, and opening it shows the greeting and the questions it offers', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING });
  assert.equal(page.started, true);
  assert.equal(page.mount.hidden, false);
  const { panel } = page;
  const launcher = page.launcher();
  assert.equal(launcher.getAttribute('aria-label'), 'open', 'the icon has no label');
  assert.equal(launcher.textContent.trim(), '', 'the icon has words in it');
  assert.ok(panel.hidden, 'the panel is open before it is asked for');
  assert.equal(launcher.getAttribute('aria-expanded'), 'false');
  assert.equal(launcher.getAttribute('aria-controls'), 'odin-chat-panel');
  await launcher.press();
  assert.equal(panel.hidden, false);
  assert.equal(launcher.getAttribute('aria-expanded'), 'true');
  assert.equal(focus.element.getAttribute('id'), 'odin-chat-question');
  assert.ok(page.lines()[0].includes('Hi there'));
  assert.ok(page.button('What is ODIN?') && page.button('Is ODIN FDA approved?'));
  // Escape and the close button put it away, and the keyboard goes back to the button
  panel.listeners.keydown[0]({ key: 'Escape' });
  assert.ok(panel.hidden);
  assert.equal(focus.element, launcher);
});

test('a question is sent to the backend, and its answer shows with a link to the page that says more', async () => {
  const page = await chat({
    [`GET ${CHAT_PATH}`]: GREETING,
    [`POST ${CHAT_PATH}`]: () => ({ status: 200, body: { answer: 'Not yet.', topic: 'fda', page: { name: 'product', title: 'Product' }, suggestions: [] } }),
  });
  await page.ask('  Is ODIN FDA approved?  ');
  assert.deepEqual(page.sent.at(-1), { key: `POST ${CHAT_PATH}`, body: { question: 'Is ODIN FDA approved?' } });
  const lines = page.lines();
  assert.ok(lines.at(-2).includes('Is ODIN FDA approved?') && lines.at(-2).includes('you'), 'the question is not in the log');
  assert.ok(lines.at(-1).includes('Not yet.'), 'the answer is not in the log');
  const [link] = page.mount.querySelectorAll('[href="/product/"]');
  assert.equal(link.textContent, 'more: Product');
  // Who said each line, for a screen reader
  assert.equal(page.mount.querySelectorAll('[data-from="you"]').length, 1);
  // A blank question sends nothing
  const count = page.sent.length;
  await page.ask('   ');
  assert.equal(page.sent.length, count);
});

test('a question it cannot answer gets the fallback and the suggested questions again, which ask when pressed', async () => {
  let asked = [];
  const page = await chat({
    [`GET ${CHAT_PATH}`]: GREETING,
    [`POST ${CHAT_PATH}`]: (body) => {
      asked.push(body.question);
      return { status: 200, body: { answer: 'Only about ODIN.', topic: null, page: null, suggestions: ['How does it work?'] } };
    },
  });
  await page.ask('weather?');
  assert.ok(page.lines().at(-1).includes('Only about ODIN.'));
  assert.equal(page.mount.querySelectorAll('[href]').length, 0, 'an answer with no page has a link');
  asked = [];
  await page.button('How does it work?').press();
  await settled();
  assert.deepEqual(asked, ['How does it work?']);
});

test('a refused or failed question shows the backend\'s message, or the chat\'s own line', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING, [`POST ${CHAT_PATH}`]: () => ({ status: 429, body: { message: 'Too many questions.' } }) });
  await page.ask('What is ODIN?');
  assert.ok(page.lines().at(-1).includes('Too many questions.'));
  assert.equal(problemText({ status: 0, body: null }, say), 'offline');
  assert.equal(problemText({ status: 500, body: null }, say), 'failed');
});

test('feedback: Yes or No first, then the vote is sent for this page with its note, and the chat says thank you', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING, [`POST ${FEEDBACK_PATH}`]: () => ({ status: 201, body: { message: 'Thank you.', id: 1 } }) });
  await page.launcher().press();
  await page.button('feedback').press();
  const [form] = page.mount.byTag('form').filter((f) => f.getAttribute('aria-labelledby') === 'odin-chat-feedback-title');
  const status = form.querySelectorAll('[role="status"]')[0];
  await form.submit();
  assert.equal(status.textContent, 'feedback_pick');
  assert.equal(page.sent.filter((s) => s.key.startsWith('POST')).length, 0, 'a vote with no answer was sent');
  const yes = page.button('answer_yes');
  await yes.press();
  assert.equal(yes.getAttribute('aria-pressed'), 'true');
  assert.equal(page.button('answer_no').getAttribute('aria-pressed'), 'false');
  page.mount.querySelectorAll('[id="odin-chat-note"]')[0].value = '  Clear page.  ';
  const event = await form.submit();
  assert.ok(event.prevented);
  assert.deepEqual(page.sent.at(-1), { key: `POST ${FEEDBACK_PATH}`, body: { page: 'home', helpful: true, note: 'Clear page.' } });
  assert.equal(status.textContent, 'feedback_thanks');
});

test('a vote without a note sends none, and a refused vote shows why', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING, [`POST ${FEEDBACK_PATH}`]: () => ({ status: 429, body: { message: 'Too much feedback.' } }) }, { page: 'product' });
  await page.button('feedback').press();
  await page.button('answer_no').press();
  const [form] = page.mount.byTag('form').filter((f) => f.getAttribute('aria-labelledby') === 'odin-chat-feedback-title');
  await form.submit();
  assert.deepEqual(page.sent.at(-1).body, { page: 'product', helpful: false, note: null });
  assert.equal(form.querySelectorAll('[role="status"]')[0].textContent, 'Too much feedback.');
});

test('a page with no name of its own has the chat but no feedback button', async () => {
  const page = await chat({ [`GET ${CHAT_PATH}`]: GREETING }, { page: '' });
  assert.equal(page.started, true);
  assert.ok(page.button('feedback').hidden);
});

test('every page has the chat\'s place, hidden until it starts, and ui.yml has every word it shows', () => {
  const layout = read('layouts/site.html');
  assert.match(layout, /<aside class="odin__chat" aria-label="\{\{ ui\.chat\.label \| escape \}\}" data-odin-chat hidden><\/aside>/);
  assert.match(layout, /startChat\(\{/);
  const script = read('js/chat.js');
  const words = read('data/ui.yml').split(/^chat:$/m)[1];
  assert.ok(words, 'ui.yml has no chat words');
  const used = new Set([...script.matchAll(/\bsay\.([a-z_]+)/g)].map((match) => match[1]));
  for (const key of [...used, 'label']) assert.match(words, new RegExp(`^  ${key}: "`, 'm'), `ui.yml has no chat word for ${key}`);
  // The styles are SASS only, under .odin
  assert.match(read('sass/main.scss'), /@import "chat";/);
  assert.match(read('sass/_chat.scss'), /^\.odin \{/m);
});

test('no square shows behind the chat icon: the chat holder has no colour of its own', () => {
  // The theme colours every aside with !important, and the chat is an aside
  const sass = read('sass/_chat.scss');
  assert.match(sass, /\.odin__chat \{[\s\S]*?background: transparent !important;[\s\S]*?> \* \{/);
  assert.match(sass, /\.odin__chat-launcher \{[^}]*@include odin-focus-ring;/, 'the icon lost its focus ring');
});
