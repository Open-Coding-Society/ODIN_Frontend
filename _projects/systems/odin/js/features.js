// The site's moving parts, started once a page's content shows:
//   [data-odin-gaze]      two drawn eyes that follow the pointer and blink now and then
//   [data-odin-explorer]  a list of eye movements; picking one makes a drawn eye act it out
//   useOdinTheme()        the green ODIN look for a visitor who has not picked a theme
// Nothing moves for a visitor who asked for less motion.

// Where a pupil sits, as a share of how far it may move, so it looks at (x, y) from (cx, cy).
export function lookAt(cx, cy, x, y, reach = 1) {
  const dx = x - cx;
  const dy = y - cy;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return { x: 0, y: 0 };
  const pull = Math.min(1, distance / 300) * reach;
  return { x: (dx / distance) * pull, y: (dy / distance) * pull };
}

// Where the pupil is at step n of a movement, as shares of its reach, and its size.
//   0 smooth pursuit: round and round, little by little
//   1 saccades: a quick jump to a new point, then still
//   2 fixation: still in the middle, with the smallest drift
//   3 pupil response: still, getting larger and smaller
const JUMPS = [[-0.8, -0.4], [0.7, 0.5], [0.6, -0.6], [-0.5, 0.7], [0, 0]];
export function motion(kind, n) {
  if (kind === 0) {
    const angle = (n / 24) * Math.PI * 2;
    return { x: Math.cos(angle) * 0.75, y: Math.sin(angle) * 0.45, size: 1 };
  }
  if (kind === 1) {
    const [x, y] = JUMPS[Math.floor(n / 6) % JUMPS.length];
    return { x, y, size: 1 };
  }
  if (kind === 2) return { x: n % 12 === 0 ? 0.04 : 0, y: 0, size: 1 };
  return { x: 0, y: 0, size: Math.floor(n / 8) % 2 === 0 ? 1.5 : 0.8 };
}

const still = (window) => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

// Puts each pupil of `eyes` where it looks at the pointer, and closes the eyes for a moment now and then.
export function startGaze(root, window) {
  for (const eyes of root.querySelectorAll('[data-odin-gaze]')) {
    if (still(window)) continue;
    const pupils = [...eyes.querySelectorAll('[data-odin-pupil]')];
    window.addEventListener('pointermove', (event) => {
      for (const pupil of pupils) {
        const box = pupil.parentElement.getBoundingClientRect();
        const { x, y } = lookAt(box.left + box.width / 2, box.top + box.height / 2, event.clientX, event.clientY);
        pupil.style.setProperty('--odin-look-x', x.toFixed(3));
        pupil.style.setProperty('--odin-look-y', y.toFixed(3));
      }
    });
    window.setInterval(() => {
      eyes.setAttribute('data-blink', '');
      window.setTimeout(() => eyes.removeAttribute('data-blink'), 160);
    }, 4200);
  }
}

// Each button in an explorer picks a movement by its place in the list, and the explorer's eye acts it out.
export function startExplorer(root, window) {
  for (const explorer of root.querySelectorAll('[data-odin-explorer]')) {
    const buttons = [...explorer.querySelectorAll('[data-odin-each] button')];
    const pupil = explorer.querySelector('[data-odin-pupil]');
    if (!pupil || buttons.length === 0) continue;
    let kind = 0;
    let n = 0;
    const pick = (index) => {
      kind = index % 4;
      n = 0;
      buttons.forEach((button, place) => button.setAttribute('aria-pressed', String(place === index)));
      explorer.setAttribute('data-motion', String(kind));
    };
    buttons.forEach((button, index) => button.addEventListener('click', () => pick(index)));
    pick(0);
    if (still(window)) continue;
    window.setInterval(() => {
      n += 1;
      const { x, y, size } = motion(kind, n);
      pupil.style.setProperty('--odin-look-x', x.toFixed(3));
      pupil.style.setProperty('--odin-look-y', y.toFixed(3));
      pupil.style.setProperty('--odin-pupil-size', String(size));
    }, 120);
  }
}

// A visitor with no saved theme sees the OCS Green theme, its ground darkened to the dark green
// of ODIN's photos. The theme script's own preview shows it and saves nothing, so Preferences
// still lists the visitor's real choice, and any theme they pick replaces this one.
// The OCS themes set 14px type on the html element, which every size in the kit is counted from,
// so ODIN shows Green with the browser's usual 16px.
const TEXT_SIZE = 16;

export function useOdinTheme(window) {
  const prefs = window.SitePreferences;
  const green = prefs?.PRESETS?.Green;
  if (!green) return false;
  try {
    if (window.localStorage.getItem('sitePreferences')) return false;
  } catch {
    return false;
  }
  prefs.preview({ ...green, size: TEXT_SIZE });
  const root = window.document.documentElement;
  root.setAttribute('data-odin-default', '');
  // The look's dark grounds are made for the Green theme. When another theme is shown over it,
  // as the Preferences page does to try one out, the look steps aside, and comes back with Green.
  if (window.MutationObserver) {
    const shown = () => root.style.getPropertyValue('--pref-bg-color').trim().toLowerCase() === green.bg.toLowerCase();
    new window.MutationObserver(() => root.toggleAttribute('data-odin-default', shown()))
      .observe(root, { attributes: true, attributeFilter: ['style'] });
  }
  return true;
}
