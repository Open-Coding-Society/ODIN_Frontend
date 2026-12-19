// The contact page's form: a visitor with no account sends a message to POST /api/odin/contact.
// The visitor first picks what the message is about from a row of chips: a pilot or trial, a school
// or team visit, the press, or something else. A pilot asks a few more things (the organization,
// what kind it is, about how many athletes and when the season starts), and the backend files it
// in the admin page's Pilot requests as well.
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

// What a message can be about, as the backend names them (TOPICS in model/odin_message.py)
export const TOPICS = ['pilot', 'visit', 'press', 'other'];

// The kinds of organization a pilot request can name (KINDS in model/odin_message.py)
export const KINDS = ['school', 'college', 'club', 'clinic', 'other'];

export const CONTACT_PATH = '/api/odin/contact';
export const PILOTS_PATH = '/api/odin/pilots';

// What the visitor typed, with the spaces around each value taken off.
export function formValues(controls) {
  return Object.fromEntries(FIELDS.map(({ key }) => [key, String(controls[key].value ?? '').trim()]));
}

// What a pilot request adds: the organization, and each of the rest the visitor filled in.
export function pilotValues(controls) {
  const values = { organization: String(controls.organization.value ?? '').trim() };
  if (controls.kind.value) values.kind = controls.kind.value;
  const athletes = Number.parseInt(String(controls.athletes.value ?? '').trim(), 10);
  if (Number.isInteger(athletes)) values.athletes = athletes;
  const season = String(controls.season.value ?? '').trim();
  if (season) values.season = season;
  return values;
}

// The words for an answer the backend did not take: the reason it gave, or the form's own words
// when it gave none (no connection, too many, a failure).
export function refusal(answer, say) {
  if (answer.status === 0) return say.offline;
  if (answer.status === 429) return answer.body?.message || say.too_many;
  if (answer.status === 400) return answer.body?.message || say.check_fields;
  return say.failed;
}

// The topic a link asks for: ?topic=pilot (the header's Request a pilot), or ?trial (the product
// page's buyer cards) for a pilot. Null when the link asks for none, or for one the form does not have.
export function askedTopic(search) {
  const params = new URLSearchParams(search ?? '');
  if (TOPICS.includes(params.get('topic'))) return params.get('topic');
  return params.has('trial') ? 'pilot' : null;
}

// True when the page was opened to ask for a trial. Kept for the links that still use ?trial.
export function asksForTrial(search) {
  return askedTopic(search) === 'pilot';
}

// True when the backend is older than topics: it refuses the topic, or a pilot's details, as not
// part of a message. The form then sends the message the way that backend takes it.
export function olderBackend(answer) {
  const errors = answer.status === 400 ? answer.body?.errors : null;
  return Boolean(errors) && Object.values(errors).includes('is not part of a message');
}

// A pilot request for an older backend, which takes only the organization: the other details go
// at the end of the message, so nothing the visitor wrote is lost.
export function olderPilot(values, details, say) {
  const lines = [
    details.kind && `${say.label_kind}: ${say[`kind_${details.kind}`] ?? details.kind}`,
    details.athletes && `${say.label_athletes}: ${details.athletes}`,
    details.season && `${say.label_season}: ${details.season}`,
  ].filter(Boolean);
  const message = lines.length ? `${values.message}\n\n${lines.join('\n')}` : values.message;
  return { ...values, message: message.slice(0, 2000), organization: details.organization };
}

export function start({ document, mount, client, words }) {
  const say = { ...words.common, ...words.page };
  // Only the first form takes it: a visitor who sent one and writes another chooses again
  let asked = askedTopic(document.location?.search);
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);

  function showForm() {
    const controls = {};
    const problems = {};
    const field = (key, control, label) => {
      const id = `odin-contact-${key}`;
      control.setAttribute('id', id);
      control.setAttribute('name', key);
      control.setAttribute('aria-describedby', `${id}-problem`);
      controls[key] = control;
      problems[key] = make('small', { id: `${id}-problem`, hidden: true });
      return make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: id }, label), control, problems[key]);
    };
    const fields = FIELDS.map(({ key, type, max, autocomplete }) => {
      const attributes = { class: 'ocs__input', required: true, maxlength: max, autocomplete };
      const control = type === 'textarea'
        ? make('textarea', { ...attributes, rows: 6 })
        : make('input', { ...attributes, type });
      return field(key, control, say[`label_${key}`]);
    });

    // The chips: one pressed at a time, or none for a message about nothing in particular
    let topic = null;
    const chips = TOPICS.map((value) => make('button', { type: 'button', class: 'ocs__btn small', 'data-topic': value,
      'aria-pressed': 'false' }, say[`topic_${value}`]));

    // What a pilot request adds, shown only for a pilot
    const pilotFields = make('div', { class: 'ocs__grid--col2', hidden: true },
      field('organization', make('input', { class: 'ocs__input', maxlength: 120, autocomplete: 'organization' }), say.organization),
      field('kind', make('select', { class: 'ocs__input' }, make('option', { value: '' }, say.kind_choose),
        KINDS.map((value) => make('option', { value }, say[`kind_${value}`]))), say.label_kind),
      field('athletes', make('input', { class: 'ocs__input', type: 'number', min: 1, max: 100000, inputmode: 'numeric' }), say.label_athletes),
      field('season', make('input', { class: 'ocs__input', maxlength: 60 }), say.label_season));
    const pilotHelp = make('p', { id: 'odin-trial-help', class: 'ocs__text', hidden: true }, say.trial_help);
    const send = make('button', { class: 'ocs__btn medium accent fill', type: 'submit' }, say.send);

    function choose(value) {
      topic = topic === value ? null : value;
      // The pressed chip takes the shared filled button
      for (const chip of chips) {
        const pressed = chip.getAttribute('data-topic') === topic;
        chip.setAttribute('aria-pressed', String(pressed));
        chip.setAttribute('class', pressed ? 'ocs__btn small accent fill' : 'ocs__btn small');
      }
      const isPilot = topic === 'pilot';
      pilotFields.hidden = !isPilot;
      pilotHelp.hidden = !isPilot;
      if (isPilot) controls.organization.setAttribute('required', '');
      else controls.organization.removeAttribute('required');
      send.textContent = isPilot ? say.send_pilot : say.send;
    }
    for (const chip of chips) chip.addEventListener('click', () => choose(chip.getAttribute('data-topic')));
    if (asked) {
      choose(asked);
      asked = null;
    }

    const status = make('p', { role: 'status' });
    const form = make('form', { class: 'ocs__stack', 'aria-labelledby': 'odin-contact-title' },
      make('h2', { id: 'odin-contact-title' }, say.form_title),
      make('fieldset', { class: 'ocs__stack' }, make('legend', {}, say.topic_legend), make('p', { class: 'ocs__links' }, chips)),
      pilotHelp,
      make('div', { class: 'ocs__grid--col2' }, fields.slice(0, 2)),
      pilotFields, fields[2],
      make('p', { class: 'ocs__links' }, send),
      status);

    // Clears what an earlier answer said about each field
    function clearProblems() {
      for (const key of Object.keys(controls)) {
        problems[key].hidden = true;
        problems[key].textContent = '';
        controls[key].removeAttribute('aria-invalid');
      }
    }

    // Sends the message, with its topic and a pilot's details. A backend older than topics gets
    // the message the way it takes it: a pilot to its pilot requests, anything else without a topic.
    async function post(values, chosen) {
      const details = chosen === 'pilot' ? pilotValues(controls) : {};
      const payload = chosen ? { ...values, topic: chosen, ...details } : values;
      const answer = await client.post(CONTACT_PATH, payload);
      if (!chosen || !olderBackend(answer)) return answer;
      return chosen === 'pilot'
        ? client.post(PILOTS_PATH, olderPilot(values, details, say))
        : client.post(CONTACT_PATH, values);
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (send.disabled) return;
      clearProblems();
      send.disabled = true;
      form.setAttribute('aria-busy', 'true');
      status.textContent = say.sending;
      const chosen = topic;
      const answer = await post(formValues(controls), chosen);
      send.disabled = false;
      form.removeAttribute('aria-busy');
      if (answer.status === 201) {
        showSent(chosen === 'pilot' ? say.pilot_received : answer.body?.message || say.sent);
        return;
      }
      status.textContent = '';
      status.append(make('span', { role: 'alert' }, refusal(answer, say)));
      // The backend names each field it could not take, with what is wrong with it
      const errors = answer.status === 400 && answer.body?.errors ? answer.body.errors : {};
      let first = null;
      for (const key of Object.keys(controls)) {
        if (!Object.hasOwn(errors, key)) continue;
        const label = key === 'organization' ? say.organization : say[`label_${key}`];
        problems[key].textContent = `${label} ${errors[key]}.`;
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
