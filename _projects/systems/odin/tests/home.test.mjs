import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');

test('home draws its opening line and its steps plainly, and keeps its cards', () => {
  const page = read('pages/home.md');
  assert.match(page, /<p class="odin__hero-kicker" data-odin-if="sections\.welcome\.kicker" data-odin-text="sections\.welcome\.kicker"><\/p>/);
  assert.doesNotMatch(page, /ocs__badge/);
  assert.match(page, /<ol class="odin__steps odin__steps--row odin__steps--plain" data-odin-each="from\.product\.steps\.items">/);
  assert.match(page, /class="ocs__nav-card"/);
});

test('home asks for the demo and a pilot, at the top and again under what a pilot is', () => {
  const page = read('pages/home.md');
  const groups = [...page.matchAll(/<p class="ocs__links odin__hero-links">([\s\S]*?)<\/p>/g)].map((match) => match[1].trim().split(/\n\s*/));
  assert.equal(groups.length, 2);
  for (const [demo, pilot, ...others] of groups) {
    // The demo waits for the page list to name it, so an older backend leaves it out
    assert.equal(demo, '<a class="ocs__btn large accent fill" data-odin-if="pages.eye_test" data-odin-route="pages.eye_test.name" data-odin-text="pages.eye_test.menu"></a>');
    // The contact form opens with Pilot picked
    assert.equal(pilot, '<a class="ocs__btn large accent" href="{{ site.odin.routes.contact | relative_url }}?topic=pilot">{{ say.request_pilot | escape }}</a>');
    assert.deepEqual(others, []);
  }
  const section = page.match(/<section class="odin__section" id="odin-pilot"[\s\S]*?<\/section>/)[0];
  assert.equal(section.match(/<li>/g).length, 3);
  assert.ok(page.indexOf('id="odin-explore"') < page.indexOf('id="odin-pilot"') && page.indexOf('id="odin-pilot"') < page.indexOf('id="odin-proof"'));
});

test('every word home prints itself is in the interface file', () => {
  const words = read('data/ui.yml').split(/^home:$/m)[1].split(/^\S/m)[0];
  const used = [...read('pages/home.md').matchAll(/\{\{ say\.([a-z_]+) \| escape \}\}/g)].map((match) => match[1]);
  assert.ok(used.length > 0);
  for (const key of used) assert.match(words, new RegExp(`^  ${key}: ".+"$`, 'm'), `ui.yml has no home word for ${key}`);
});

test('no button on home has a play mark, since none of them plays anything', () => {
  assert.doesNotMatch(read('sass/_site.scss'), /25B7/);
});
