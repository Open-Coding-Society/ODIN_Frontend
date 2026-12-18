import assert from 'node:assert/strict';
import { test } from 'node:test';

import { asksForTrial, CONTACT_PATH, FIELDS, formValues, refusal, start, TOPICS } from '../js/contact.js';
import { fakeDocument, focus, h } from './fake-dom.mjs';

// Each word is its own name, so a test can look for it
const KEYS = ['form_title', 'label_name', 'label_email', 'label_message', 'send', 'sending', 'sent', 'send_another',
  'check_fields', 'too_many', 'failed', 'offline', 'label_topic', 'topic_none', 'topic_pilot', 'topic_school', 'topic_press',
  'topic_general'];
const say = Object.fromEntries(KEYS.map((key) => [key, key]));
const TYPED = { name: '  Ada Lovelace ', email: 'ada@example.com', message: 'How do I get a demo?' };

// The contact form on a page, with a client that answers each POST with the next answer given.
// `seen` collects what each POST sent, and `during` what the form showed while it waited.
function contactPage(...answers) {
  const mount = h('div');
  const seen = [];
  const during = [];
  const client = {
    post: async (path, body) => {
      seen.push({ path, body });
      during.push({ text: mount.textContent, disabled: send().disabled, busy: form().getAttribute('aria-busy') });
      return answers.shift();
    },
  };
  start({ document: fakeDocument(mount), mount, client, words: { common: {}, page: say } });
  const form = () => mount.byTag('form')[0];
  const send = () => mount.querySelectorAll('[type="submit"]')[0];
  const control = (key) => mount.querySelectorAll(`[name="${key}"]`)[0];
  const type = (values) => { for (const [key, value] of Object.entries(values)) control(key).value = value; };
  return { mount, seen, during, form, send, control, type };
}

test('the form has a labelled, required field for each part of a message, held to the backend\'s limits', () => {
  const { mount, control } = contactPage();
  for (const { key, max } of FIELDS) {
    const input = control(key);
    assert.ok(input, `no field for ${key}`);
    assert.equal(input.getAttribute('required'), '');
    assert.equal(input.getAttribute('maxlength'), String(max));
    assert.equal(input.getAttribute('class'), 'ocs__input');
    const label = mount.querySelectorAll(`[for="${input.getAttribute('id')}"]`)[0];
    assert.equal(label.textContent, `label_${key}`);
  }
  assert.equal(control('email').getAttribute('type'), 'email');
  assert.equal(control('message').tagName, 'TEXTAREA');
});

test('what the visitor typed is sent with the spaces around it taken off', () => {
  const controls = Object.fromEntries(Object.entries(TYPED).map(([key, value]) => [key, { value }]));
  assert.deepEqual(formValues(controls), { name: 'Ada Lovelace', email: 'ada@example.com', message: 'How do I get a demo?' });
});

test('sending posts the message, waits with the button off, then thanks the visitor', async () => {
  const page = contactPage({ status: 201, body: { message: 'Thank you. Your message was sent.', id: 1 } });
  page.type(TYPED);
  const event = await page.form().submit();
  assert.equal(event.prevented, true, 'the browser must not send the form itself');
  assert.equal(page.seen.length, 1);
  assert.equal(page.seen[0].path, CONTACT_PATH);
  assert.equal(page.seen[0].body.name, 'Ada Lovelace');
  assert.deepEqual(page.during[0], { text: page.during[0].text, disabled: true, busy: 'true' });
  assert.match(page.during[0].text, /sending/);
  assert.match(page.mount.textContent, /Thank you\. Your message was sent\./);
  assert.equal(page.mount.byTag('form').length, 0);
  assert.equal(focus.element.getAttribute('role'), 'status');
});

test('after sending, the visitor can write another message in an empty form', async () => {
  const page = contactPage({ status: 201, body: { id: 1 } });
  page.type(TYPED);
  await page.form().submit();
  assert.ok(page.mount.textContent.startsWith('sent'), page.mount.textContent);
  await page.mount.querySelectorAll('[type="button"]').find((button) => button.textContent === 'send_another').press();
  assert.equal(page.mount.byTag('form').length, 1);
  assert.equal(page.control('name').value ?? '', '');
});

test('a refused message shows the backend\'s reason beside each field it names, and keeps what was typed', async () => {
  const page = contactPage({ status: 400, body: { message: 'The message could not be sent.', errors: { email: 'must be an email address' } } });
  page.type({ ...TYPED, email: 'ada.example.com' });
  await page.form().submit();
  assert.match(page.mount.textContent, /The message could not be sent\./);
  const email = page.control('email');
  assert.equal(email.getAttribute('aria-invalid'), 'true');
  assert.equal(email.value, 'ada.example.com');
  assert.equal(page.control('name').value, TYPED.name);
  const problem = page.mount.querySelectorAll(`[id="${email.getAttribute('aria-describedby')}"]`)[0];
  assert.equal(problem.textContent, 'label_email must be an email address.');
  assert.equal(problem.hidden, false);
  assert.equal(page.control('name').getAttribute('aria-invalid'), null);
  assert.equal(focus.element, email);
  assert.equal(page.send().disabled, false);
});

test('sending again clears what the last answer said', async () => {
  const page = contactPage({ status: 400, body: { errors: { email: 'must be an email address' } } }, { status: 0, body: null });
  page.type(TYPED);
  await page.form().submit();
  await page.form().submit();
  assert.equal(page.control('email').getAttribute('aria-invalid'), null);
  assert.doesNotMatch(page.mount.textContent, /must be an email address/);
  assert.match(page.mount.textContent, /offline/);
});

test('each answer that is not a sent message has words of its own', () => {
  assert.equal(refusal({ status: 0, body: null }, say), 'offline');
  assert.equal(refusal({ status: 429, body: { message: 'Wait an hour.' } }, say), 'Wait an hour.');
  assert.equal(refusal({ status: 429, body: null }, say), 'too_many');
  assert.equal(refusal({ status: 400, body: {} }, say), 'check_fields');
  assert.equal(refusal({ status: 500, body: { message: 'Traceback' } }, say), 'failed');
});

test('a second press while the message is sending sends nothing more', async () => {
  let finish;
  const mount = h('div');
  let posts = 0;
  const client = { post: () => { posts += 1; return new Promise((done) => { finish = done; }); } };
  start({ document: fakeDocument(mount), mount, client, words: { common: {}, page: say } });
  const form = mount.byTag('form')[0];
  for (const { key } of FIELDS) mount.querySelectorAll(`[name="${key}"]`)[0].value = 'x';
  const first = form.submit();
  await form.submit();
  finish({ status: 201, body: {} });
  await first;
  assert.equal(posts, 1);
});

test('a link with ?trial opens the form asking for a trial', () => {
  assert.equal(asksForTrial('?trial=1'), true);
  assert.equal(asksForTrial('?trial'), true);
  assert.equal(asksForTrial(''), false);
  assert.equal(asksForTrial(undefined), false);
});

test('a visitor may say what the message is about, and leaving it blank sends no topic', async () => {
  const page = contactPage({ status: 201, body: { id: 1 } }, { status: 201, body: { id: 2 } });
  const topic = page.control('topic');
  assert.equal(topic.tagName, 'SELECT');
  assert.equal(topic.getAttribute('required'), null);
  assert.equal(page.mount.querySelectorAll(`[for="${topic.getAttribute('id')}"]`)[0].textContent, 'label_topic');
  assert.deepEqual(topic.byTag('option').map((option) => option.getAttribute('value')), ['', ...TOPICS]);
  page.type({ ...TYPED, topic: 'press' });
  await page.form().submit();
  assert.equal(page.seen[0].body.topic, 'press');
  await page.mount.querySelectorAll('[type="button"]')[0].press();
  page.type({ ...TYPED, topic: '' });
  await page.form().submit();
  assert.equal(Object.hasOwn(page.seen[1].body, 'topic'), false);
});

test('a trial request never carries a topic, since the pilot form keeps none', async () => {
  const page = contactPage({ status: 201, body: { id: 1 } });
  page.type({ ...TYPED, topic: 'press' });
  const pilot = page.mount.querySelectorAll('[id="odin-pilot-request"]')[0];
  pilot.checked = true;
  await pilot.change();
  page.mount.byTag('input').find((input) => input.getAttribute('autocomplete') === 'organization').value = 'Clinic';
  await page.form().submit();
  assert.equal(page.seen[0].path, '/api/odin/pilots');
  assert.equal(Object.hasOwn(page.seen[0].body, 'topic'), false);
});
