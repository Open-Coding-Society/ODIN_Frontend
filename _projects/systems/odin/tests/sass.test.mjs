import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const sass = new URL('../sass/', import.meta.url);
const files = readdirSync(sass).filter((name) => name.endsWith('.scss'));
const read = (name) => readFileSync(new URL(name, sass), 'utf8');
const TOKENS = '_tokens.scss';

// SCSS without its comments and without #{...}, so a word in a comment is never taken for code
// and an interpolation's braces are never taken for a block.
const code = (text) => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/\s\/\/ .*$/gm, '')
  .replace(/#\{[^}]*\}/g, 'INTERPOLATED');

// The blocks of a file as { selector, body }, at every depth. A block's body is its own text
// with nested blocks left in.
function blocks(text) {
  const found = [];
  const open = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '{') {
      open.push({ selector: text.slice(start, index).trim(), from: index + 1 });
      start = index + 1;
    } else if (text[index] === '}') {
      const block = open.pop();
      found.push({ selector: block.selector, body: text.slice(block.from, index), depth: open.length, parents: open.map((parent) => parent.selector) });
      start = index + 1;
    } else if (text[index] === ';') {
      start = index + 1;
    }
  }
  return found;
}

// Every declaration of a file as [property, value], whatever block it is in.
function declarations(text) {
  return text.split(/[{};]/)
    .map((part) => part.trim().match(/^(--[\w-]+|[a-z-]+)\s*:\s*(.+)$/s))
    .filter((match) => match !== null)
    .map((match) => [match[1], match[2]]);
}

// The CSS colour keywords. `transparent` and `currentcolor` are not colours of their own.
const NAMED = ('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown '
  + 'burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod '
  + 'darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon '
  + 'darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray '
  + 'dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green '
  + 'greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon '
  + 'lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon '
  + 'lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta '
  + 'maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen '
  + 'mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab '
  + 'orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum '
  + 'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna '
  + 'silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet '
  + 'wheat white whitesmoke yellow yellowgreen').split(' ');
// Functions that make a colour. color-mix is the one the kit uses, over the theme's own colours.
const COLOUR_FUNCTIONS = /(?<![\w-])(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|lighten|darken|saturate|desaturate|adjust-hue|adjust-color|scale-color|change-color|mix|tint|shade)\(/;

test('main.scss imports every partial in the folder, tokens first', () => {
  const imports = [...code(read('main.scss')).matchAll(/@import "([^"]+)";/g)].map((match) => match[1]);
  const own = imports.filter((name) => !name.includes('/'));
  const partials = files.filter((name) => name.startsWith('_')).map((name) => name.slice(1, -'.scss'.length));
  assert.deepEqual([...own].sort(), [...partials].sort());
  assert.equal(own[0], 'tokens');
});

test('the kit uses @import, which the Jekyll build understands, never @use', () => {
  for (const name of files) assert.ok(!/@use\b|@forward\b/.test(code(read(name))), `${name} has @use or @forward`);
});

test('no file names a colour: every colour comes from the OCS theme', () => {
  for (const name of files) {
    const text = code(read(name));
    assert.ok(!/\$odin-(paper|ink|signal)\b/.test(text), `${name} has a colour token of its own, which ignores the theme`);
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(text), `${name} has a hex colour`);
    // The theme's own variables are set by the theme, never by the kit
    assert.ok(!/(^|[{;\s])--pref-[a-z-]+\s*:/.test(text), `${name} sets a theme variable`);
    for (const [property, value] of declarations(text)) {
      assert.ok(!COLOUR_FUNCTIONS.test(value), `${name}: ${property} makes a colour with a function`);
      for (const word of value.toLowerCase().split(/[^a-z-]+/)) {
        assert.ok(!NAMED.includes(word), `${name}: ${property} uses the colour ${word}`);
      }
    }
  }
});

test('every rule starts with .odin or is an .odin__ block, so the kit styles no other page', () => {
  const scoped = /^(html)?\.odin(?![\w-])|^\.odin__[a-z][a-z-]*(?![\w])/;
  let checked = 0;
  for (const name of files) {
    for (const { selector, parents } of blocks(code(read(name)))) {
      // A mixin's rules are placed by whoever includes it, and a nested rule is under its parent
      if (selector.startsWith('@mixin') || parents.some((parent) => parent.startsWith('@mixin'))) continue;
      if (selector.startsWith('@')) {
        // A block handed to a mixin is placed where the mixin is included, so its rules are checked too
        assert.match(selector, /^@(media|supports|include)\b/, `${name}: ${selector} is not an at-rule the kit uses`);
        continue;
      }
      if (parents.some((parent) => !parent.startsWith('@'))) continue;
      for (const part of selector.split(/,(?![^(]*\))/).map((text) => text.trim())) {
        assert.match(part, scoped, `${name}: ${part} is not under .odin`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 0);
});

test('the scope check reads rules inside an at-rule and refuses a bare tag there', () => {
  const found = blocks(code('@media (max-width: 10px) {\n  body { margin: 0; }\n}\n.odin { p { margin: 0; } }'));
  assert.deepEqual(found.map((block) => block.selector), ['body', '@media (max-width: 10px)', 'p', '.odin']);
  assert.deepEqual(found[0].parents, ['@media (max-width: 10px)']);
});

// WCAG relative luminance and contrast ratio of two #rrggbb colours.
function luminance(hex) {
  const channel = (index) => {
    const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}
function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
// What color-mix(in srgb, first percent%, second) gives.
function mix(first, percent, second) {
  const blend = (index) => Math.round(
    (parseInt(first.slice(1 + index * 2, 3 + index * 2), 16) * percent
      + parseInt(second.slice(1 + index * 2, 3 + index * 2), 16) * (100 - percent)) / 100,
  ).toString(16).padStart(2, '0');
  return `#${blend(0)}${blend(1)}${blend(2)}`;
}

test('no file names a typeface: the page uses the OCS theme\'s', () => {
  for (const name of files) {
    for (const [property, value] of declarations(code(read(name)))) {
      if (!/^(font-family|--odin-font-[a-z]+)$/.test(property)) continue;
      assert.match(value.trim(), /^var\(--[a-z-]+\)$/, `${name}: ${property} names a typeface`);
    }
  }
});

// The OCS themes, as [name, { bg, text, accent }]: the stylesheet's own default (a page before the
// theme script runs), the script's site default and every preset a visitor can pick.
function themes() {
  const repo = new URL('../../../../', import.meta.url);
  const script = readFileSync(new URL('assets/js/user-preferences.js', repo), 'utf8');
  const sheet = readFileSync(new URL('_sass/open-coding/theme/user-preferences.scss', repo), 'utf8');
  const found = [];
  const root = (key) => sheet.match(new RegExp(`--pref-${key}: (#[0-9a-fA-F]{6});`))[1];
  found.push(['the stylesheet default', { bg: root('bg-color'), text: root('text-color'), accent: root('accent-color') }]);
  const colour = (body, key) => body.match(new RegExp(`\\b${key}: '(#[0-9a-fA-F]{6})'`))[1];
  const site = script.match(/const SITE_DEFAULT = \{([\s\S]*?)\};/)[1];
  found.push(['Site Default', { bg: colour(site, 'bg'), text: colour(site, 'text'), accent: colour(site, 'accent') }]);
  const presets = script.match(/const PRESETS = \{([\s\S]*?)\n {2}\};/)[1];
  for (const [, name, body] of presets.matchAll(/^ {4}([A-Z][\w ]*): \{([\s\S]*?)\},/gm)) {
    found.push([name, { bg: colour(body, 'bg'), text: colour(body, 'text'), accent: colour(body, 'accent') }]);
  }
  return found;
}

test('the theme list is read from the OCS theme files', () => {
  const names = themes().map(([name]) => name);
  assert.ok(names.includes('Site Default') && names.includes('Light') && names.includes('Sepia'), names.join(', '));
  assert.ok(names.length >= 9, names.join(', '));
});

test('in every OCS theme, text, quiet text and the accent keep 4.5 to 1, and so does text on an accent fill', () => {
  const tokens = read(TOKENS);
  const share = (alias) => {
    const found = tokens.match(new RegExp(`--odin-${alias}: color-mix\\(in srgb, var\\(--odin-ink\\) (\\d+)%, var\\(--odin-paper\\)\\);`));
    assert.ok(found, `the tokens file has no --odin-${alias} mix`);
    return Number(found[1]);
  };
  const [tintShare, quietShare] = [share('tint'), share('quiet')];
  for (const [theme, { bg, text, accent }] of themes()) {
    const [tint, quiet] = [mix(text, tintShare, bg), mix(text, quietShare, bg)];
    const pairs = {
      'text on the page': [text, bg],
      'text on a tinted panel': [text, tint],
      'quiet text on the page': [quiet, bg],
      'quiet text on a tinted panel': [quiet, tint],
      'the accent on the page': [accent, bg],
      'the accent on a tinted panel': [accent, tint],
      'page-coloured text on an accent fill': [bg, accent],
    };
    for (const [label, [front, back]] of Object.entries(pairs)) {
      assert.ok(contrast(front, back) >= 4.5, `${theme}: ${label} is ${contrast(front, back).toFixed(2)} to 1`);
    }
  }
});

test('the shared pieces\' surface, border and muted text are the kit\'s shades, over the values the theme script writes', () => {
  // The theme script writes --panel, --ui-border and --text-muted on the html element's own
  // style, which outranks a plain rule. Marked important, the kit's shades win, so a card, a
  // callout and a badge sit on the same ground as the rest of the page.
  const tokens = read(TOKENS);
  for (const [name, alias] of [['--panel', 'tint'], ['--ui-border', 'rule'], ['--text-muted', 'quiet']]) {
    assert.match(tokens, new RegExp(`${name}: var\\(--odin-${alias}\\) !important;`), `${name} is not held to --odin-${alias}`);
  }
});

test('the ODIN look has two grounds, and its shared pieces and bold part use them', () => {
  const site = read('_site.scss');
  const look = site.slice(site.indexOf('&[data-odin-default] {'), site.indexOf('// Drawn eyes'));
  assert.ok(look.length > 0);
  // The page and one step up, both from the theme's own ground: darker and with less colour
  assert.match(look, /--odin-paper: #\{unquote\("oklch\(from var\(--pref-bg-color\) calc\(l \* [\d.]+\) calc\(c \* [\d.]+\) h\)"\)\};/);
  assert.match(look, /--odin-tint: #\{unquote\("oklch\(from var\(--pref-bg-color\) calc\(l \* [\d.]+\) calc\(c \* [\d.]+\) h\)"\)\};/);
  assert.equal(look.match(/--odin-[a-z]+:/g).length, 3, 'the look sets the page, the step up and the line, and no other shade');
  // Nothing in the look paints with the theme's own ground, the lighter shade it replaced
  assert.doesNotMatch(look.replace(/oklch\(from var\(--pref-bg-color\)/g, ''), /var\(--pref-bg-color\)/);
  assert.match(look, /\.ocs__btn:not\(\.fill\) \{\s*background: transparent;/);
  assert.match(look, /\.ocs__callout \{\s*background-color: var\(--odin-tint\) !important;/);
  assert.match(look, /\.ocs__btn\.accent\.fill \{\s*color: var\(--odin-paper\) !important;/);
  assert.match(look, /input,\s*select,\s*textarea \{\s*background-color: var\(--odin-paper\) !important;/);
  // The bold part is the ground with a little accent, not a fill of it, so its words are the
  // text colour (the rule outside the look writes them in the page's colour) and its figures the accent
  assert.match(look, /\.odin__bold \{[\s\S]*?h2,\s*p,\s*dt,\s*dd \{\s*color: var\(--odin-ink\) !important;/);
  assert.match(look, /\.ocs__facts\.odin__figures dt \{\s*color: var\(--odin-signal\) !important;/);
  assert.match(look, /\.odin__bold \{\s*background: color-mix\(in oklab, var\(--odin-signal\) \d+%, var\(--odin-paper\)\);/);
});

test('the about page shows the team two to a row, one on a phone, with each job on one line', () => {
  const sass = read('_site.scss');
  assert.match(sass, /\.odin__team \{[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[\s\S]*?@include odin-narrow \{\s*grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(sass, /\.odin__person-head \{[\s\S]*?\.ocs__badge \{[^}]*white-space: nowrap;/);
  assert.match(sass, /\.ocs__facts\.odin__person-facts \{[\s\S]*?dd \{\s*font-size: \$odin-text-caption;/);
});

test('on a phone every shared button is tall enough for a thumb', () => {
  assert.match(code(read('_base.scss')), /\.odin \.ocs__btn \{\s*@include odin-narrow \{[^}]*min-height: 44px;/);
});

test('the News calendar: the month on a badge reads on the accent, and a phone column gives its whole width to the day', () => {
  const news = code(read('_news.scss'));
  assert.match(news, /span:first-child \{[^}]*background: var\(--odin-signal\);\s*color: var\(--odin-paper\) !important;/);
  assert.match(news, /@include odin-narrow \{\s*th \{\s*padding-right: 0;\s*padding-left: 0;\s*\}\s*td \{\s*padding: 0;/);
});

test('on a phone the eye on Product comes before its buttons and stays in view', () => {
  const site = code(read('_site.scss'));
  const phone = site.slice(site.lastIndexOf('.ocs__split.odin__explorer {'));
  assert.match(phone, /\.odin__moves \{\s*order: 2;/);
  assert.match(phone, /> \.odin__eye-stage \{\s*position: sticky;\s*top: 0;[^}]*order: 1;/);
});

test('on a phone the tabs of News and Admin share their row, so the last one is not cut off', () => {
  assert.match(code(read('_app.scss')), /\.ocs__tabs-list \{[\s\S]*?@include odin-narrow \{\s*flex-wrap: wrap;/);
  assert.match(code(read('_app.scss')), /\.ocs__tabs-btn \{[\s\S]*?@include odin-narrow \{\s*flex: 1 0 auto;\s*padding-right: 0\.375rem;\s*padding-left: 0\.375rem;/);
});
