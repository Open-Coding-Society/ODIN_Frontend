import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { lookup } from '../js/bind.js';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');

// What the backend sends, by name only: the keys of the site basics, and for each page its
// sections with the parts each one has (ODIN_Backend, model/dataconfigs). A page that asks for
// a part not listed here would show the error state, so a misspelled path fails this test first.
const SITE = ['name', 'tagline', 'phone', 'email', 'address', 'copyright', 'instagram', 'linkedin', 'logo_dark', 'logo_light',
  'icon', 'notice_title', 'notice', 'notice_short'];
const PAGES = {
  home: { welcome: ['kicker', 'title', 'text', 'image', 'image_alt', 'action'], approach: ['kicker', 'title', 'text'], explore: ['title'], eyes: ['image', 'image_alt'] },
  product: {
    opening: ['kicker', 'title', 'text', 'image', 'image_alt'],
    still: ['image', 'image_alt'],
    goal: ['title', 'text', 'image', 'image_alt'],
    steps: ['title', 'items'],
    demo: ['kicker', 'title', 'text'],
    warning: ['title', 'text'],
    tasks: ['title', 'items'],
    measures: ['title', 'text', 'items'],
    features: ['title', 'items'],
    statistics: ['title', 'text', 'items'],
    audience: ['title', 'items'],
    pitch: ['title', 'text'],
  },
  details: { guide: ['items'] },
  marketing: {
    intro: ['kicker', 'title', 'text', 'image', 'image_alt'],
    audience: ['title', 'items'],
    message: ['title', 'text'],
    pillars: ['title', 'items'],
    channels: ['title', 'items'],
    funnel: ['title', 'text', 'items'],
    metrics: ['title', 'items'],
  },
  account: { intro: ['text'] },
  about: { mission: ['text', 'image', 'image_alt'], company: ['title', 'items'], team: ['title', 'text'], project: ['title', 'text'], data: ['title', 'items'] },
  contact: { intro: ['text'], phone: ['title'], email: ['title'], address: ['title'], evonexus: ['image', 'image_alt', 'image_link'] },
  admin: { intro: ['text'] },
  news: { intro: ['text'] },
  not_found: { message: ['title', 'text', 'action'] },
};
const ITEM = ['title', 'text'];
const PERSON = ['kicker', 'title', 'image', 'image_alt', 'image_link'];
const MENU_ITEM = ['name', 'title', 'description', 'menu', 'current'];

// The other pages a page file shows sections of, from its front matter as odin_borrow.
function borrowsOf(file) {
  const found = read(file).match(/^odin_borrow: \[([^\]]*)\]$/m);
  return found ? found[1].split(',').map((name) => name.trim()) : [];
}

// Content in that shape, with the path itself as each value.
function contextFor(page, borrow = []) {
  const record = (keys, prefix) => Object.fromEntries(keys.map((key) => [key, `${prefix}.${key}`]));
  const sections = {};
  for (const [name, parts] of Object.entries(PAGES[page])) {
    sections[name] = record(parts, `sections.${name}`);
    if (parts.includes('items')) sections[name].items = [record(ITEM, 'item')];
  }
  return {
    site: record(SITE, 'site'),
    page: record(['name', 'title', 'description', 'tab'], 'page'),
    menu: [record(MENU_ITEM, 'item')],
    hubs: [record(MENU_ITEM, 'item')],
    more: [record(MENU_ITEM, 'item')],
    team: [record(PERSON, 'item')],
    // As the page context builds it: only the pages with an address here
    pages: Object.fromEntries(routedNames().map((name) => [name, record(['name', 'title', 'description', 'menu'], `pages.${name}`)])),
    sections,
    from: Object.fromEntries(borrow.map((other) => [other, contextFor(other).sections])),
  };
}

// Every path a file's marks ask for, as [mark, path].
function paths(text) {
  return [...text.matchAll(/\bdata-odin-(text|paragraphs|src|alt|image-href|content|href|tel|mail|route|current|if|each)="([^"]+)"/g)]
    .map((match) => [match[1], match[2]]);
}

// Each page's address in _config.yml, as [address, name].
function routes() {
  const config = readFileSync(new URL('../../../_config.yml', kit), 'utf8');
  return [...config.matchAll(/^ {4}([a-z][a-z0-9_]*): "(\/[^"]*)"$/gm)].map((match) => [match[2], match[1]]);
}

function routedNames() {
  return routes().map(([, name]) => name);
}

// The backend's name for each page file: the name _config.yml lists at the file's address.
function pageNames() {
  const byAddress = Object.fromEntries(routes());
  const names = {};
  for (const file of readdirSync(new URL('pages/', kit), { recursive: true }).filter((name) => /\.(md|html)$/.test(name))) {
    const address = read(`pages/${file}`).match(/^permalink: (\/\S*)$/m)[1];
    names[`pages/${file}`] = byAddress[address];
  }
  return names;
}

function assertPathsExist(file, context) {
  const found = paths(read(file));
  for (const [mark, path] of found) {
    // An item's parts are checked against the shape of one item of the list it is in
    const from = path.startsWith('item.') ? { item: { ...Object.fromEntries(ITEM.map((key) => [key, key])), ...Object.fromEntries([...MENU_ITEM, ...PERSON, 'items'].map((key) => [key, key])) } } : context;
    assert.notEqual(lookup(from, path), undefined, `${file}: data-odin-${mark}="${path}" is not something the backend sends`);
    // A list inside a list belongs to its item
    if (mark === 'each' && !path.startsWith('item.')) assert.ok(Array.isArray(lookup(context, path)), `${file}: ${path} is not a list`);
  }
  return found.length;
}

test('every page file shows a page the backend has', () => {
  const names = pageNames();
  assert.ok(Object.keys(names).length > 0);
  for (const [file, name] of Object.entries(names)) {
    assert.ok(Object.hasOwn(PAGES, name), `${file} is at an address _config.yml gives to ${name}, which the backend does not have`);
  }
});

test('every path a page asks for is a part the backend sends for that page', () => {
  for (const [file, name] of Object.entries(pageNames())) {
    assert.ok(assertPathsExist(file, contextFor(name, borrowsOf(file))) > 0, `${file} asks the backend for nothing`);
  }
});

test('every path the layout asks for is in the site basics, the page details or the menu, on every page', () => {
  for (const name of Object.keys(PAGES)) assertPathsExist('layouts/site.html', contextFor(name));
});

// One element's opening tag in a file, by a class it carries.
function tagWith(file, className) {
  const found = read(file).match(new RegExp(`<[a-z]+\\b[^>]*\\bclass="[^"]*\\b${className}\\b[^"]*"[^>]*>`));
  assert.ok(found, `${file} has no element with the class ${className}`);
  return found[0];
}

test('the pages use the shared OCS pieces where one does the job, not a kit copy of them', () => {
  const pagesAndScripts = ['pages/home.md', 'pages/product.md', 'pages/about.md', 'pages/marketing.md', 'pages/account.md', 'js/my-account.js',
    'js/dom.js', 'js/eye-test.js', 'js/admin.js', 'js/records.js'].map(read).join('\n');
  for (const replaced of ['odin__hub', 'odin__hub-name', 'odin__hub-text', 'odin__kicker', 'odin__cards',
    'odin__card', 'odin__onward', 'odin__actions', 'odin__notice-box', 'odin__tiles', 'odin__tile', 'odin__tile-value',
    'odin__tile-detail', 'odin__panel', 'odin__table', 'odin__table-wrap']) {
    assert.doesNotMatch(pagesAndScripts, new RegExp(`\\b${replaced}(?![\\w-])`), `${replaced} has a shared ocs__ piece`);
  }
});

test('the home page opens on the mission and the eyes, then the approach, a card for each hub and the steps', () => {
  const home = read('pages/home.md');
  assert.match(home, /data-odin-gaze/);
  // The mission and the steps are the product page's own sections, so the backend holds one copy
  assert.deepEqual(borrowsOf('pages/home.md'), ['product']);
  assert.match(home, /data-odin-paragraphs="from\.product\.goal\.text"/);
  assert.match(home, /data-odin-text="sections\.approach\.title"/);
  assert.match(home, /<ul class="odin__hubs" data-odin-if="hubs" data-odin-each="hubs">/);
  assert.match(home, /<a class="ocs__nav-card" data-odin-route="item\.name">/);
  assert.match(home, /data-odin-each="from\.product\.steps\.items"/);
  // The two buttons lead to parts of the same page
  assert.match(home, /href="#odin-explore"/);
  assert.match(home, /href="#odin-steps"/);
});

test('the product page holds the demo, with the line that it is not a medical test before it', () => {
  const page = read('pages/product.md');
  assert.match(page, /^odin_app: eye-test$/m);
  assert.match(page, /<section class="odin__section odin__demo" id="odin-demo"/);
  assert.ok(page.indexOf('sections.warning.text') < page.indexOf('data-odin-app'), 'the warning comes after the demo');
  for (const name of Object.keys(PAGES.product)) assert.match(page, new RegExp(`sections\\.${name}\\.`), `the product page does not show ${name}`);
});

test('the picture that repeats has a still one for a visitor who asked for less motion', () => {
  assert.match(read('pages/product.md'), /odin__loop-still" data-odin-src="sections\.still\.image"/);
  assert.match(read('sass/_site.scss'), /prefers-reduced-motion: reduce\) \{\s*\.odin__loop-moving \{\s*display: none;/);
});

test('each person on the about page is a card in a list, with their photo, name, job and facts all showing', () => {
  const about = read('pages/about.md');
  assert.match(about, /<ul class="odin__team" data-odin-each="team">\s*<template>\s*<li>\s*<article class="ocs__card odin__person">/);
  assert.match(about, /<dl class="ocs__facts odin__person-facts" data-odin-each="item\.items">/);
  assert.doesNotMatch(about, /<details/);
  assert.match(about, /data-odin-src="item\.image" data-odin-alt="item\.image_alt"/);
});

test('a figure is the name of its fact and what it counts is the fact, so both are read in that order', () => {
  const how = read('pages/product.md');
  assert.match(how, /<dl class="ocs__facts odin__figures" data-odin-each="sections\.statistics\.items">\s*<template>\s*<div>\s*<dt data-odin-text="item\.title"><\/dt>\s*<dd data-odin-text="item\.text"><\/dd>/);
});

test('the marketing page shows each part of the plan', () => {
  const page = read('pages/marketing.md');
  for (const name of Object.keys(PAGES.marketing)) {
    assert.match(page, new RegExp(`sections\\.${name}\\.`), `the marketing page does not show ${name}`);
  }
});

test('a part a section may not have is guarded, so the page shows without it', () => {
  for (const file of Object.keys(pageNames())) {
    for (const [tag] of read(file).matchAll(/<[a-z]+\b[^>]*\bdata-odin-text="sections\.[a-z_]+\.(kicker|action)"[^>]*>/g)) {
      assert.match(tag, /\bdata-odin-if="sections\.[a-z_]+\.(kicker|action)"/, `${file}: ${tag} is not guarded`);
    }
  }
});

test('the not found page has the backend\'s words and a way home', () => {
  const page = read('pages/not-found.md');
  assert.match(page, /<h1 data-odin-text="sections\.message\.title"><\/h1>/);
  assert.match(page, /^search_exclude: true$/m);
  const button = tagWith('pages/not-found.md', 'ocs__btn');
  assert.match(button, /\bdata-odin-route="pages\.home\.name"/);
  assert.match(button, /\bdata-odin-text="sections\.message\.action"/);
});

test('the product page points to the regulatory notice right under its claim', () => {
  assert.match(read('pages/product.md'), /data-odin-text="sections\.opening\.text"><\/p>\s*<p><a href="#odin-notice" data-odin-text="site\.notice_short"><\/a><\/p>/);
});
