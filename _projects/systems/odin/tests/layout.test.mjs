import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const kit = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, kit), 'utf8');
const layout = read('layouts/site.html');
// Every page source, at any depth: Markdown and HTML
const pages = readdirSync(new URL('pages/', kit), { recursive: true })
  .filter((name) => /\.(md|html)$/.test(name)).map((name) => `pages/${name}`);

// The part of a Liquid file a browser gets: without the comments that explain it.
const markup = (text) => text.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '');
// What is left of markup when its Liquid, its script blocks and its tags are taken out: the words
// written straight into it.
const literalWords = (text) => markup(text)
  .replace(/^---\n[\s\S]*?\n---\n/, '')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, '')
  .replace(/<[^>]+>/g, '')
  .replace(/&[a-z]+;/g, '');

test('the layout is a whole document of its own, not a page inside the shared OCS layout', () => {
  assert.ok(!layout.startsWith('---'), 'the layout has front matter, so it sits inside another layout');
  // Nothing but Liquid's own lines comes before the document starts
  assert.match(markup(layout).replace(/\{%-?[\s\S]*?-?%\}/g, ''), /^\s*<!DOCTYPE html>/);
  assert.match(layout, /<html lang="en" class="odin">/);
  assert.match(layout, /<meta charset="utf-8">/);
  assert.match(layout, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(layout, /<main class="odin__main" id="odin-main"[\s>]/);
});

test('the layout loads the OCS stylesheet and the theme script from the site, with the baseurl', () => {
  assert.match(layout, /<link rel="stylesheet" href="\{\{ '\/assets\/css\/style\.css' \| relative_url \}\}">/);
  assert.match(layout, /<script src="\{\{ '\/assets\/js\/user-preferences\.js' \| relative_url \}\}"><\/script>/);
});

test('the layout loads no font of its own, so the page uses the OCS theme\'s typeface', () => {
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(markup(layout)), 'the layout loads a web font');
  assert.ok(!/@font-face/.test(layout), 'the layout declares a font');
});

test('the skip link leads to the main part of the page', () => {
  assert.match(layout, /<a class="odin__skip" href="#odin-main">/);
});

test('no markup in the kit styles itself: no style attribute and no style block', () => {
  for (const path of ['layouts/site.html', ...pages]) {
    const text = markup(read(path));
    assert.ok(!/\sstyle\s*=/.test(text), `${path} has a style attribute`);
    assert.ok(!/<style[\s>]/.test(text), `${path} has a style block`);
  }
});

test('no word is written straight into the layout or a page: each comes from the interface file or the backend', () => {
  for (const path of ['layouts/site.html', ...pages]) {
    const words = literalWords(read(path)).match(/[A-Za-z][A-Za-z']+/g) ?? [];
    assert.deepEqual(words, [], `${path} has words of its own`);
  }
});

test('every word the layout prints is read from the interface file, which has it', () => {
  const ui = read('data/ui.yml');
  const keys = [...layout.matchAll(/\{\{\s*ui\.([a-z_]+)/g)].map((match) => match[1]);
  assert.ok(keys.length > 0);
  for (const key of keys) {
    // A key holds words, or a group of words for a page's script (app)
    assert.match(ui, new RegExp(`^${key}:( ".+")?$`, 'm'), `data/ui.yml has no ${key}`);
  }
});

test('a page with a script of its own names it in its front matter, and the interface file has its words', () => {
  const ui = read('data/ui.yml');
  const apps = pages.map((path) => read(path).match(/^odin_app: ([a-z-]+)$/m)?.[1]).filter(Boolean);
  assert.deepEqual(apps.sort(), ['admin', 'contact', 'eye-test', 'my-account', 'news', 'vr-news']);
  for (const app of apps) {
    assert.ok(readdirSync(new URL('js/', kit)).includes(`${app}.js`), `js/${app}.js does not exist`);
    assert.match(ui, new RegExp(`^${app}:$`, 'm'), `data/ui.yml has no words for ${app}`);
    assert.match(read(`js/${app}.js`), /^export function start\(/m, `js/${app}.js has no start function`);
  }
  // Each such page has one place for its script to fill
  for (const path of pages.filter((file) => /^odin_app:/m.test(read(file)))) {
    assert.equal((read(path).match(/\bdata-odin-app\b/g) || []).length, 1, `${path} has no single data-odin-app part`);
  }
  // The script starts only once the page's content shows, and only once
  assert.match(layout, /onReady,/);
  assert.match(layout, /if \(appStarted\) return;/);
});

test('every page starts with front matter that names the ODIN layout and its own address', () => {
  assert.ok(pages.length > 0);
  const addresses = [];
  for (const path of pages) {
    const text = read(path);
    assert.ok(text.startsWith('---\n'), `${path} does not start with front matter`);
    const frontMatter = text.slice(4, text.indexOf('\n---', 4));
    assert.match(frontMatter, /^layout: projects\/odin\/site$/m, `${path} does not use the ODIN layout`);
    const address = frontMatter.match(/^permalink: (\/\S*)$/m);
    assert.ok(address, `${path} has no permalink`);
    addresses.push(address[1]);
  }
  assert.equal(new Set(addresses).size, addresses.length, 'two pages share an address');
});

test('the layout holds the three states, all hidden until a script shows one', () => {
  const tags = [...markup(layout).matchAll(/<[a-z]+\b[^>]*\bdata-odin-state="[a-z]+"[^>]*>/g)].map((match) => match[0]);
  const state = (tag) => tag.match(/data-odin-state="([a-z]+)"/)[1];
  // The header, then the three states of the page itself, then the footer
  assert.deepEqual(tags.map(state), ['ready', 'loading', 'error', 'ready', 'ready']);
  assert.deepEqual(tags.map((tag) => tag.match(/^<([a-z]+)/)[1]), ['header', 'div', 'div', 'div', 'footer']);
  // With JavaScript off no state shows, and the noscript line says why
  for (const tag of tags) assert.match(tag, /\shidden[\s>]/, `the ${state(tag)} part is not hidden to start with`);
  assert.match(tags[1], /\brole="status"/);
  assert.match(tags[2], /\brole="alert"/);
  assert.match(layout, /<noscript>\s*<p class="ocs__loading">\{\{ ui\.noscript \| escape \}\}<\/p>\s*<\/noscript>/);
  // The page's own content sits in the ready part, so none of it shows until the backend answers.
  const ready = markup(layout).match(/data-odin-state="ready" hidden>([\s\S]*?)<noscript>/)[1];
  // Preferences sits under its title; the sign-in page shows the kit's own form in place of the template's.
  assert.equal((ready.match(/\{\{ content \}\}/g) || []).length, 2);
  assert.match(ready, /\{%- if page\.permalink == site\.odin\.account\.login %\}\s*\{% include projects\/odin\/sign-in\.html %\}\s*\{%- elsif account_page %\}[\s\S]*<div class="odin__account">\s*\{\{ content \}\}\s*<\/div>\s*\{%- else %\}\s*\{\{ content \}\}\s*\{%- endif %\}/);
  const retry = markup(layout).match(/<button\b[^>]*\bdata-odin-retry[^>]*>/)[0];
  assert.match(retry, /\bclass="ocs__btn medium accent fill"/);
  assert.match(retry, /\btype="button"/);
});

test('a plain script shows the loading part and stands in when the modules cannot be loaded', () => {
  const scripts = [...layout.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter((match) => match[2].trim() !== '');
  // Besides these two, only the account pages' own scripts (the dashboard's base URL, sign out)
  const plain = scripts.find((match) => /show\('loading'\);/.test(match[2]));
  const modules = scripts.find((match) => /startPage\(/.test(match[2]));
  assert.ok(plain && modules && scripts.indexOf(plain) < scripts.indexOf(modules), 'the plain script does not come before the page script');
  assert.ok(!/type="module"/.test(plain[1] ?? ''), 'the first script is a module, which fails with the others');
  assert.match(modules[1], /type="module"/);
  assert.match(plain[2], /show\('loading'\);/);
  // It listens from the window on the way down, where a script's own error can be caught
  assert.match(plain[2], /window\.addEventListener\('error', \(event\) => \{[\s\S]*\}, true\);/);
  assert.match(plain[2], /event\.target instanceof HTMLScriptElement/);
  // Nothing in it reads the script after it, which does not exist yet while this one runs
  assert.ok(!/nextElementSibling/.test(plain[2]));
  assert.match(plain[2], /show\('error'\);/);
  // Every part of a state is switched, not only the first: the header, the page and the footer are all ready parts
  assert.match(plain[2], /querySelectorAll\('\[data-odin-state\]'\)/);
});

test('the page script imports config.js and the odin modules from the site, with the baseurl', () => {
  const imports = [...layout.matchAll(/from '(\{\{ site\.baseurl \}\}[^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(imports, [
    '{{ site.baseurl }}/assets/js/api/config.js',
    '{{ site.baseurl }}/assets/js/projects/odin/content.js',
    '{{ site.baseurl }}/assets/js/projects/odin/page.js',
    '{{ site.baseurl }}/assets/js/projects/odin/tone.js',
    // The header's account part, on every page
    '{{ site.baseurl }}/assets/js/projects/odin/client.js',
    '{{ site.baseurl }}/assets/js/projects/odin/account.js',
    // The chat in the corner, with the page's feedback inside it
    '{{ site.baseurl }}/assets/js/projects/odin/chat.js',
    // The moving parts and the ODIN look
    '{{ site.baseurl }}/assets/js/projects/odin/features.js',
    // Only on a page with a script of its own (odin_app in its front matter)
    '{{ site.baseurl }}/assets/js/projects/odin/{{ page.odin_app }}.js',
    // Only on an account page: the template's sign out, which its own layout set up
    '{{ site.baseurl }}/assets/js/api/logout.js',
  ]);
  // Liquid values reach JavaScript through jsonify
  for (const value of ['page_name', 'site.odin.routes', 'site.baseurl', 'ui.loading', 'ui.error_title']) {
    assert.ok(layout.includes(`{{ ${value} | jsonify }}`), `${value} is not passed through jsonify`);
  }
});

test('the main part can take the keyboard after a retry', () => {
  const main = markup(layout).match(/<main\b[^>]*>/)[0];
  assert.match(main, /\btabindex="-1"/);
  assert.match(main, /\bdata-odin-main\b/);
});

test('every page has an address in _config.yml, and every address there has a page', () => {
  const config = readFileSync(new URL('../../../_config.yml', kit), 'utf8');
  const block = config.match(/^odin:\n(?:(?: {2}.*|)\n)*/m)[0];
  // The lines under routes, up to the next setting of the odin block
  const routes = [...block.match(/^ {2}routes:\n((?: {4}.*\n)+)/m)[1].matchAll(/^ {4}([a-z][a-z0-9_]*): "(\/[^"]*)"$/gm)].map((match) => match[2]);
  assert.ok(routes.length > 0);
  const addresses = pages.map((path) => read(path).match(/^permalink: (\/\S*)$/m)[1]);
  assert.deepEqual([...routes].sort(), [...addresses].sort());
});

test('the header builds its menu from the backend, with no link written in', () => {
  const lists = [...markup(layout).matchAll(/<ul\b[^>]*\bdata-odin-each="menu"[^>]*>\s*<template>([\s\S]*?)<\/template>/g)].map((match) => match[1]);
  assert.equal(lists.length, 1);
  for (const template of lists) {
    assert.match(template, /\bdata-odin-route="item\.name"/);
    assert.match(template, /\bdata-odin-text="item\.menu"/);
    assert.ok(!/\bhref=/.test(template), 'a menu link has an address written in');
  }
  // The header's menu marks the page being shown
  assert.match(lists[0], /\bdata-odin-current="item\.current"/);
  // A backend that lists no page for the menu leaves the menus out, and the page still shows
  const guarded = [...markup(layout).matchAll(/<(nav|ul)\b[^>]*\bdata-odin-if="menu"[^>]*>/g)];
  assert.equal(guarded.length, 1);
});

test('each menu is a nav with a label from the interface file', () => {
  const navs = [...markup(layout).matchAll(/<nav\b[^>]*>/g)].map((match) => match[0]);
  assert.equal(navs.length, 5);
  assert.match(navs[0], /aria-label="\{\{ ui\.menu \| escape \}\}"/);
  assert.match(navs[1], /aria-label="\{\{ ui\.account_menu \| escape \}\}"/);
  assert.match(navs[2], /aria-label="\{\{ ui\.account_tabs \| escape \}\}"/);
  // The footer's two lists of pages are named by their headings, which come from the interface file
  for (const [nav, name] of [[navs[3], 'explore'], [navs[4], 'more']]) {
    assert.match(nav, new RegExp(`aria-labelledby="odin-footer-${name}"`));
    assert.match(markup(layout), new RegExp(`<h2 id="odin-footer-${name}">\\{\\{ ui\\.footer_${name} \\| escape \\}\\}</h2>`));
  }
});

test('the header has one account button: log in, or the name of who is signed in, with no menu under it', () => {
  const header = markup(layout).match(/<header\b[\s\S]*?<\/header>/)[0];
  const account = header.match(/<nav\b[^>]*ui\.account_menu[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.ok(!/data-odin-/.test(account), 'the account button waits for something from the backend');
  // Log in or the account's name, and nothing else
  assert.equal((account.match(/<a\b/g) || []).length, 2);
  assert.doesNotMatch(account, /topic=pilot/);
  assert.doesNotMatch(account, /<details|<button/);
  assert.match(account, /<li data-account="signed-out"><a class="ocs__btn small accent" href="\{\{ site\.odin\.account\.login \| relative_url \}\}"/);
  assert.match(account, /<li data-account="signed-in" hidden><a class="ocs__btn small accent" href="\{\{ site\.odin\.routes\.account \| relative_url \}\}" data-account-name><\/a><\/li>/);
});

test('the account\'s pages are tabs, and the admin one stays hidden until the backend says Admin', () => {
  const tabs = markup(layout).match(/<nav class="ocs__tabs odin__account-tabs"[\s\S]*?<\/nav>/)[0];
  assert.match(tabs, /site\.odin\.routes\.account [\s\S]*site\.odin\.account\.preferences [\s\S]*<li data-account-admin hidden><a class="ocs__tabs-btn" href="\{\{ site\.odin\.routes\.admin \| relative_url \}\}"/);
  const config = readFileSync(new URL('../../../_config.yml', kit), 'utf8');
  const address = config.match(/^ {2}account:\n(?: {4}.*\n)*? {4}preferences: "(\/[^"]*)"$/m)[1];
  const page = readFileSync(new URL('../../../navigation/authentication/analytics.md', kit), 'utf8');
  assert.equal(page.match(/^permalink: (\/\S*)$/m)[1], address);
  const dashboard = readFileSync(new URL('../../../_layouts/dashboard-v2.html', kit), 'utf8');
  assert.match(dashboard, /^layout: projects\/odin\/site$/m);
});

test('the sign-in page keeps every id the template\'s login kit looks for, and no word or style of its own', () => {
  const form = read('includes/sign-in.html');
  const script = readFileSync(new URL('../login/js/login-page.js', kit), 'utf8');
  const wanted = new Set([...script.matchAll(/getElementById\('([A-Za-z-]+)'\)/g)].map((match) => match[1]));
  for (const id of wanted) assert.ok(form.includes(`id="${id}"`), `the sign-in page has no ${id}`);
  assert.equal((form.match(/class="ocs__field form-group"/g) || []).length, 10);
  assert.doesNotMatch(markup(form), /\sstyle\s*=|<style/);
  assert.deepEqual(literalWords(form).match(/[A-Za-z][A-Za-z']+/g) ?? [], []);
  const ui = read('data/ui.yml');
  for (const [, key] of form.matchAll(/\{\{\s*ui\.([a-z_]+)/g)) assert.match(ui, new RegExp(`^${key}: ".+"$`, 'm'), `data/ui.yml has no ${key}`);
});

test('the login kit finds the sign-up button: it is the first button inside .signup-card', () => {
  const script = readFileSync(new URL('../login/js/login-page.js', kit), 'utf8');
  assert.match(script, /querySelector\("\.signup-card button"\)/);
  const card = markup(read('includes/sign-in.html')).match(/<div class="signup-card">([\s\S]*?)<\/div>/g);
  assert.equal(card.length, 1);
  assert.deepEqual(card[0].match(/<button[^>]*>/g), ['<button class="ocs__btn large accent fill" type="submit">']);
});

test('the sign-in page has no chat over its button, and a forgotten password leads to a page the site has', () => {
  assert.match(layout, /\{%- unless page\.permalink == site\.odin\.account\.login %\}\s*<aside class="odin__chat"[^\n]*\s*\{%- endunless %\}/);
  const form = read('includes/sign-in.html');
  assert.match(form, /href="\{\{ site\.odin\.routes\.contact \| append: '\?topic=other' \| relative_url \}\}">\{\{ ui\.forgot \| escape \}\}/);
  assert.doesNotMatch(form, /\/support/);
});

test('every page ends with one line that says this is a concept site and the device is not cleared', () => {
  const footer = markup(layout).match(/<footer\b[\s\S]*?<\/footer>/)[0];
  assert.match(footer, /<p class="odin__small-print">\{\{ ui\.small_print \| escape \}\}<\/p>\s*<\/footer>/);
  const line = read('data/ui.yml').match(/^small_print: "(.+)"$/m)[1];
  assert.match(line, /Student concept site/);
  assert.match(line, /not cleared by the FDA/);
});

test('every class the layout and the pages use is an ocs class or has a rule in the kit\'s styles', () => {
  const styles = readdirSync(new URL('sass/', kit)).map((name) => read(`sass/${name}`)).join('\n');
  for (const path of ['layouts/site.html', 'includes/sign-in.html', ...pages]) {
    const classes = [...markup(read(path)).matchAll(/\bclass="([^"]+)"/g)].flatMap((match) => match[1].split(/\s+/));
    for (const name of classes.filter((word) => word.startsWith('odin'))) {
      // A variant is written inside its block as &--variant
      const [block, variant] = name.split('--');
      const written = variant === undefined
        ? styles.includes(`.${name}`)
        : styles.includes(`.${name}`) || (styles.includes(`.${block} {`) && styles.includes(`&--${variant} {`));
      assert.ok(written, `${path}: ${name} has no rule in sass/`);
    }
  }
});

test('the page script starts the tone watcher on the html element', () => {
  assert.match(layout, /watchTone\(document\.documentElement, \{ styleOf: getComputedStyle, Observer: MutationObserver \}\);/);
});

test('the logo links home through the address _config.yml gives the home page', () => {
  assert.match(layout, /<a class="odin__brand" href="\{\{ site\.odin\.routes\.home \| relative_url \}\}">/);
  // The logo in the header and again in the footer, each a link home. Its description names the
  // site, which is what the link leads to
  const logos = [...markup(layout).matchAll(/<img class="odin__logo"[^>]*>/g)].map((match) => match[0]);
  assert.deepEqual(logos, Array(2).fill('<img class="odin__logo" data-odin-src="site.logo_dark" data-odin-alt="site.name">'));
  assert.equal([...markup(layout).matchAll(/<a class="odin__brand" href="\{\{ site\.odin\.routes\.home \| relative_url \}\}">\s*<img class="odin__logo"/g)].length, 2);
});

test('every image in the layout and the pages gets its description from the backend', () => {
  for (const path of ['layouts/site.html', ...pages]) {
    for (const [image] of markup(read(path)).matchAll(/<img\b[^>]*>/g)) {
      assert.match(image, /\bdata-odin-src="[a-z_.]+"/, `${path}: ${image} has no source from the backend`);
      assert.match(image, /\bdata-odin-alt="[a-z_.]+"/, `${path}: ${image} has no description from the backend`);
    }
  }
});

test('each page that makes the product\'s claims carries the full regulatory notice, never optional', () => {
  const pointing = pages.filter((path) => read(path).includes('#odin-notice'));
  assert.deepEqual(pointing.sort(), ['pages/demo.md', 'pages/details.md', 'pages/product.md']);
  for (const path of pointing) {
    assert.match(read(path), /<aside class="ocs__callout odin__notice" id="odin-notice">[\s\S]*<p data-odin-text="site\.notice"><\/p>\s*<\/aside>/);
    assert.ok(!/data-odin-if="site\.notice"/.test(read(path)), `${path} guards the notice`);
  }
});

test('the tab\'s icon comes from the backend, and until then the browser is given an empty one', () => {
  const icon = markup(layout).match(/<link rel="icon"[^>]*>/)[0];
  assert.match(icon, /\bhref="data:,"/);
  assert.match(icon, /\bdata-odin-image-href="site\.icon"/);
  assert.match(icon, /\bdata-odin-if="site\.icon"/);
});

test('the top menu is Home, Product, About and News, with no demo link and no pilot button', () => {
  const config = readFileSync(new URL('../../../_config.yml', kit), 'utf8');
  assert.match(config, /^ {2}menu: \[home, product, about, news\]$/m);
  const header = markup(layout).match(/<header\b[\s\S]*?<\/header>/)[0];
  assert.doesNotMatch(header, /topic=pilot|request_pilot/);
  assert.doesNotMatch(read('data/ui.yml'), /^request_pilot:/m);
});
