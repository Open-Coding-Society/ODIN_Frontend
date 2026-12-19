import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name) => readFileSync(new URL(`../sass/${name}`, import.meta.url), 'utf8');

test('on a phone the demo box comes before the explanation, so Start shows without scrolling', () => {
  const sass = read('_site.scss');
  assert.match(sass, /\.odin__section\.odin__demo \.odin__workbench > \.odin__app \{[\s\S]*?@include odin-narrow \{\s*order: -1;/);
});
