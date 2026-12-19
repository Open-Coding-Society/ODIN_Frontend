import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');
const layout = read('layouts/site.html');
// The part of a Liquid file a browser gets: without the comments that explain it.
const markup = (text) => text.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '');

test('the footer has four columns of where to go next, with the notices kept under them', () => {
  const footer = markup(layout).match(/<footer\b[\s\S]*?<\/footer>/)[0];
  const config = readFileSync(new URL('../../../_config.yml', kit), 'utf8');
  assert.match(config, /^ {2}explore: \[product, eye_test, about, news\]$/m);
  assert.match(config, /^ {2}footer: \[contact, marketing, details\]$/m);
  // The pages come from those lists, with the backend's words
  assert.match(footer, /<ul data-odin-each="explore">/);
  assert.match(footer, /<ul data-odin-if="more" data-odin-each="more">/);
  assert.doesNotMatch(footer, /request_pilot/);
  // The same phone, email and address the contact page shows, and the social links
  for (const part of ['data-odin-tel="site.phone"', 'data-odin-mail="site.email"', 'data-odin-text="site.address"', 'data-odin-href="site.instagram"', 'data-odin-href="site.linkedin"', 'data-odin-text="site.tagline"']) {
    assert.ok(footer.includes(part), `the footer has no ${part}`);
  }
  // Four columns; on a phone the two lists of pages side by side, the other two across
  const sass = read('sass/_frame.scss');
  assert.match(sass, /\.odin__footer-columns \{[\s\S]*?grid-template-columns: minmax\(0, 1\.4fr\) repeat\(3, minmax\(0, 1fr\)\);[\s\S]*?@include odin-narrow \{[^}]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
});
