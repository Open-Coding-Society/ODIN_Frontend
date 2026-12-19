// Teams on the Account page (GET /api/odin/team). A trainer makes a team and shares its six-letter
// code; athletes join with the code from their own account, after agreeing to what the trainer
// sees. The trainer's card shows the code, how many joined and how many have a baseline, and a
// table of the athletes: their name, when they joined, whether they have a baseline and when they
// last ran the demo, never a score. An athlete sees the teams they joined and can leave any of them.
// A backend without teams answers 404, and then nothing is shown.

import { fill, h, table, when } from './dom.js';

export const TEAM_PATH = '/api/odin/team';

// A code as the athlete typed it, the way the backend tidies it: capitals, no spaces or dashes
export function tidyCode(value) {
  return String(value ?? '').toUpperCase().replace(/[\s-]/g, '');
}

// The line under the trainer's team: how many joined and, with baselines, how many have one
export function teamCounts(team, say) {
  const athletes = fill(team.athlete_count === 1 ? say.team_one : say.team_many, { n: team.athlete_count });
  if (typeof team.baseline_count !== 'number') return athletes;
  return `${athletes}, ${fill(say.team_baselines, { n: team.baseline_count })}`;
}

// What the table says about an athlete's baseline: yes, not yet, or nothing when the backend
// has no baselines
export function baselineWord(row, say) {
  if (row.has_baseline === true) return say.team_yes;
  if (row.has_baseline === false) return say.team_not_yet;
  return '–';
}

export async function start({ document, mount, client, say, locale }) {
  const make = (tag, attributes, ...children) => h(document, tag, attributes, ...children);

  // A small form: one labelled field, an optional extra part, a button and a line for its answer
  function smallForm({ id, label, input, extra = null, button, onSend }) {
    const problem = make('p', { role: 'alert' });
    const send = make('button', { class: 'ocs__btn small accent fill', type: 'submit' }, button);
    input.setAttribute('id', id);
    input.setAttribute('class', 'ocs__input');
    const form = make('form', { class: 'ocs__stack' },
      make('div', { class: 'ocs__field' }, make('label', { class: 'ocs__label', for: id }, label), input), extra,
      make('p', { class: 'ocs__links' }, send), problem);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (send.disabled) return;
      send.disabled = true;
      problem.textContent = '';
      const answer = await onSend();
      send.disabled = false;
      if (answer.status >= 200 && answer.status < 300) { load(); return; }
      problem.textContent = answer.status === 0 ? say.offline : answer.body?.message || say.team_failed;
    });
    return form;
  }

  // A button that sends one request and shows the teams again when it worked
  function action(label, send, extra = {}) {
    const button = make('button', { class: 'ocs__btn small', type: 'button', ...extra }, label);
    button.addEventListener('click', async () => {
      button.disabled = true;
      const answer = await send();
      button.disabled = false;
      if (answer.status === 200) load();
    });
    return button;
  }

  function trainerCard(team) {
    return make('div', { class: 'ocs__stack' },
      make('h3', {}, team.name),
      make('p', {}, say.team_code_label, ' ', make('strong', { 'data-team-code': team.code }, team.code)),
      make('p', { class: 'ocs__text' }, say.team_invite),
      make('p', {}, teamCounts(team, say)),
      team.athletes.length
        ? table(document, say.team_caption, [say.team_col_name, say.team_col_joined, say.team_col_baseline, say.team_col_last, ''],
          team.athletes.map((row) => [row.name, when(row.joined_at, locale), baselineWord(row, say),
            row.last_run ? when(row.last_run, locale) : say.team_never,
            action(say.team_remove_athlete, () => client.remove(`${TEAM_PATH}/athletes/${row.id}`), { 'data-remove-athlete': row.id })]))
        : make('p', {}, say.team_empty),
      make('p', { class: 'ocs__links' }, action(say.team_delete, () => client.remove(TEAM_PATH))));
  }

  function makeTeamForm() {
    const name = make('input', { maxlength: 80, required: true, name: 'team-name' });
    return smallForm({ id: 'odin-team-name', label: say.team_name_label, input: name, button: say.team_make,
      onSend: () => client.post(TEAM_PATH, { name: name.value.trim() }) });
  }

  function joinForm() {
    const code = make('input', { maxlength: 8, required: true, name: 'team-code', autocomplete: 'off' });
    const agree = make('input', { type: 'checkbox', id: 'odin-team-agree', name: 'team-agree', required: true });
    return smallForm({ id: 'odin-team-code', label: say.team_code_input, input: code, button: say.team_join,
      extra: make('label', {}, agree, ' ', say.team_agree),
      onSend: () => client.post(`${TEAM_PATH}/join`, { code: tidyCode(code.value), agree: agree.checked === true }) });
  }

  async function load() {
    const answer = (await client.get(TEAM_PATH)) ?? { status: 0 };
    if (answer.status === 404 || answer.status === 401 || answer.status === 403) { mount.replaceChildren(); return; }
    const heading = make('h2', { id: 'odin-teams' }, say.teams_title);
    if (answer.status !== 200 || !answer.body || !Array.isArray(answer.body.joined)) {
      mount.replaceChildren(make('section', { class: 'ocs__card ocs__stack odin__teams', 'aria-labelledby': 'odin-teams' }, heading,
        make('p', {}, answer.status === 0 ? say.offline : say.team_failed)));
      return;
    }
    const { trains, joined } = answer.body;
    const joinedList = joined.length
      ? make('ul', { class: 'ocs__stack' }, joined.map((team) => make('li', {},
        fill(say.team_joined_line, { team: team.name, trainer: team.trainer ?? '' }), ' ',
        action(say.team_leave, () => client.remove(`${TEAM_PATH}/joined/${team.id}`), { 'data-leave-team': team.id }))))
      : null;
    mount.replaceChildren(make('section', { class: 'ocs__card ocs__stack odin__teams', 'aria-labelledby': 'odin-teams' },
      heading,
      trains ? trainerCard(trains) : makeTeamForm(),
      make('h3', {}, say.team_join_title),
      joinedList,
      joinForm()));
  }

  await load();
}
