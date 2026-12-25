import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lookAt, motion, useOdinTheme } from '../js/features.js';

test('a pupil looks toward the pointer, more the farther it is, and never past its reach', () => {
  assert.deepEqual(lookAt(0, 0, 0, 0), { x: 0, y: 0 });
  const near = lookAt(0, 0, 30, 0);
  const far = lookAt(0, 0, 3000, 0);
  assert.ok(near.x > 0 && near.x < far.x);
  assert.equal(far.x, 1);
  assert.ok(lookAt(0, 0, 0, -500).y === -1);
});

test('each movement moves the pupil its own way', () => {
  // Smooth pursuit goes round; a saccade holds still between its jumps; fixation barely moves; the pupil changes size
  assert.notDeepEqual(motion(0, 1), motion(0, 2));
  assert.deepEqual(motion(1, 1), motion(1, 2));
  assert.notDeepEqual(motion(1, 1), motion(1, 7));
  assert.ok(Math.abs(motion(2, 12).x) < 0.1);
  assert.notEqual(motion(3, 1).size, motion(3, 9).size);
});

function fakeWindow(saved) {
  const previewed = [];
  const attributes = {};
  return {
    previewed,
    attributes,
    localStorage: { getItem: () => saved },
    document: { documentElement: { setAttribute: (name, value) => { attributes[name] = value; } } },
    SitePreferences: { PRESETS: { Green: { bg: 'g', text: 't', accent: 'a', size: 14 } }, preview: (prefs) => previewed.push(prefs) },
  };
}

test('a visitor with no theme of their own gets the OCS Green theme at 16px, shown and not saved', () => {
  const window = fakeWindow(null);
  assert.equal(useOdinTheme(window), true);
  assert.deepEqual(window.previewed, [{ bg: 'g', text: 't', accent: 'a', size: 16 }]);
  assert.ok(Object.hasOwn(window.attributes, 'data-odin-default'));
});

test('a visitor who picked a theme keeps it', () => {
  const window = fakeWindow('{"bg":"x"}');
  assert.equal(useOdinTheme(window), false);
  assert.deepEqual(window.previewed, []);
});

test('the ODIN look steps aside while another theme is shown over it, and comes back with Green', () => {
  const window = fakeWindow(null);
  let ground = 'g';
  let changed;
  const root = window.document.documentElement;
  root.style = { getPropertyValue: (name) => (name === '--pref-bg-color' ? ground : '') };
  root.toggleAttribute = (name, on) => { if (on) window.attributes[name] = ''; else delete window.attributes[name]; };
  window.MutationObserver = class {
    constructor(run) { changed = run; }
    observe(target, options) { assert.equal(target, root); assert.deepEqual(options.attributeFilter, ['style']); }
  };
  useOdinTheme(window);
  ground = '#ffffff';
  changed();
  assert.equal(Object.hasOwn(window.attributes, 'data-odin-default'), false);
  ground = ' G ';
  changed();
  assert.ok(Object.hasOwn(window.attributes, 'data-odin-default'));
});
