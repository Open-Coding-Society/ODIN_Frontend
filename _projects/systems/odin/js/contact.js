// The contact page's form: a visitor with no account sends a message to POST /api/odin/contact.
// It shows each state: sending (the button waits), sent (a thank-you and a way to send another),
// refused (the backend's reason, beside each field it names), too many, and no connection. What
// the visitor typed stays in the form until the message is sent.

import { h } from './dom.js';

// The form's fields, in order. `max` matches the backend's limit (model/odin_message.py), so the
// browser stops a visitor before the backend would refuse them.
export const FIELDS = [
  { key: 'name', type: 'text', max: 100, autocomplete: 'name' },
  { key: 'email', type: 'email', max: 255, autocomplete: 'email' },
  { key: 'message', type: 'textarea', max: 2000 },
];

export const CONTACT_PATH = '/api/odin/contact';

// The topics a visitor may pick, the backend's own (model/odin_message.py). Left blank, the backend
// picks one from the message's words.
export const TOPICS = ['pilot', 'school', 'press', 'general'];

// What the visitor typed, with the spaces around each value taken off.
export function formValues(controls) {
  return Object.fromEntries(FIELDS.map(({ key }) => [key, String(controls[key].value ?? '').trim()]));
}

// The words for an answer the backend did not take: the reason it gave, or the form's own words
// when it gave none (no connection, too many, a failure).
export function refusal(answer, say) {
  if (answer.status === 0) return say.offline;
  if (answer.status === 429) return answer.body?.message || say.too_many;
  if (answer.status === 400) return answer.body?.message || say.check_fields;
  return say.failed;
}

// True when the page was opened to ask for a trial (a "Request a trial" button links here with ?trial).
export function asksForTrial(search) {
  return new URLSearchParams(search ?? '').has('trial');
}

export function start({ document, mount, client, words }) {
  const say = { ...words.common, ...words.page };
  // Only the first form takes it: a visitor who sent one and writes another chooses again
  let trialAsked = asksForTrial(document.location?.search);
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);

  function showForm() {
    const controls = {};
    const problems = {};
    const fields = FIELDS.map(({ key, type, max, autocomplete }) => {
      const id = `odin-contact-${key}`;
      const attributes = { class: 'ocs__input', id, name: key, required: true, maxlength: max, autocomplete,
        'aria-describedby': `${id}-problem` };
      controls[key] = type === 'textarea'
        ? make('textarea', { ...attributes, rows: 6 })
        : make('input', { ...attributes, type });
      problems[key] = make('small', { id: `${id}-problem`, hidden: true });
      return make('div', { class: 'ocs__field' },
        make('label', { class: 'ocs__label', for: id }, say[`label_${key}`]), controls[key], problems[key]);
    });
    const topic = make('select', { class: 'ocs__input', id: 'odin-contact-topic', name: 'topic' },
      make('option', { value: '' }, say.topic_none),
      TOPICS.map((value) => make('option', { value }, say[`topic_${value}`])));
    const topicField = make('div', { class: 'ocs__field' },
      make('label', { class: 'ocs__label', for: 'odin-contact-topic' }, say.label_topic), topic);
    const send = make('button', { class: 'ocs__btn medium accent fill', type: 'submit' }, say.send);
    const pilot = make('input', { type: 'checkbox', id: 'odin-pilot-request', 'aria-describedby': 'odin-trial-help' });
    const organization = make('input', { class: 'ocs__input', maxlength: 120, autocomplete: 'organization' });
    const orgField = make('label', { class: 'ocs__field', hidden: true }, say.organization, organization);
    const showPilot = () => {
      orgField.hidden = !pilot.checked;
      organization.required = pilot.checked;
      send.textContent = pilot.checked ? say.send_pilot : say.send;
    };
    pilot.addEventListener('change', showPilot);
    if (trialAsked) {
      pilot.checked = true;
      showPilot();
      trialAsked = false;
    }
    const status = make('p', { role: 'status' });
    const form = make('form', { class: 'ocs__stack', 'aria-labelledby': 'odin-contact-title' },
      make('h2', { id: 'odin-contact-title' }, say.form_title),
      make('div', { class: 'ocs__grid--col2' }, fields.slice(0, 2)),
      make('label', {}, pilot, ' ', say.request_pilot),
      make('p', { id: 'odin-trial-help', class: 'odin__aside' }, say.trial_help),
      orgField, topicField, fields[2],
      make('p', { class: 'ocs__links' }, send),
      status);

    // Clears what an earlier answer said about each field
    function clearProblems() {
      for (const { key } of FIELDS) {
        problems[key].hidden = true;
        problems[key].textContent = '';
        controls[key].removeAttribute('aria-invalid');
      }
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (send.disabled) return;
      clearProblems();
      send.disabled = true;
      form.setAttribute('aria-busy', 'true');
      status.textContent = say.sending;
      const payload = formValues(controls);
      const isPilot = pilot.checked;
      if (isPilot) payload.organization = organization.value.trim();
      // A trial request goes to its own table, which keeps no topic
      else if (TOPICS.includes(topic.value)) payload.topic = topic.value;
      const answer = await client.post(isPilot ? '/api/odin/pilots' : CONTACT_PATH, payload);
      send.disabled = false;
      form.removeAttribute('aria-busy');
      if (answer.status === 201) {
        showSent(isPilot ? say.pilot_received : answer.body?.message || say.sent);
        return;
      }
      status.textContent = '';
      status.append(make('span', { role: 'alert' }, refusal(answer, say)));
      // The backend names each field it could not take, with what is wrong with it
      const errors = answer.status === 400 && answer.body?.errors ? answer.body.errors : {};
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

    mount.replaceChildren(form);
  }

  function showSent(text) {
    const again = make('button', { class: 'ocs__btn medium accent', type: 'button' }, say.send_another);
    again.addEventListener('click', showForm);
    const box = make('div', { class: 'ocs__callout', role: 'status', tabindex: '-1' },
      make('p', {}, text), make('p', {}, again));
    mount.replaceChildren(box);
    box.focus();
  }

  showForm();
}
