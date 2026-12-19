import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name) => readFileSync(new URL(`../sass/${name}`, import.meta.url), 'utf8');

test('the marketing plan\'s five steps sit in one row on a wide screen and stack on a phone', () => {
  const sass = read('_hub.scss');
  assert.match(sass, /\.odin__steps--row\.odin__funnel \{\s*grid-template-columns: repeat\(5, minmax\(0, 1fr\)\);\s*@include odin-narrow \{\s*grid-template-columns: minmax\(0, 1fr\);/);
  const page = readFileSync(new URL('../pages/marketing.md', import.meta.url), 'utf8');
  assert.match(page, /<ol class="odin__steps odin__steps--row odin__funnel" data-odin-each="sections\.funnel\.items">/);
});
