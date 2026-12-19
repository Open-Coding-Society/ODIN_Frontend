import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');

test('home draws its opening line and its steps plainly, and keeps its buttons and cards', () => {
  const page = read('pages/home.md');
  assert.match(page, /<p class="odin__hero-kicker" data-odin-if="sections\.welcome\.kicker" data-odin-text="sections\.welcome\.kicker"><\/p>/);
  assert.doesNotMatch(page, /ocs__badge/);
  assert.match(page, /<ol class="odin__steps odin__steps--row odin__steps--plain" data-odin-each="from\.product\.steps\.items">/);
  // The two buttons and the cards stay
  assert.match(page, /class="ocs__btn large accent fill" data-odin-route="pages\.product\.name"/);
  assert.match(page, /class="ocs__btn large accent" data-odin-route="pages\.about\.name"/);
  assert.match(page, /class="ocs__nav-card"/);
});
