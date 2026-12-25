// The sign-in page's two parts, log in and sign up: one shows at a time. The forms themselves are
// run by the template's login kit, which finds them by their ids.

// Shows the part a tab names and marks that tab as the one picked.
export function showPart(root, name) {
  for (const part of root.querySelectorAll('[data-sign-in-part]')) part.hidden = part.getAttribute('data-sign-in-part') !== name;
  for (const tab of root.querySelectorAll('[data-sign-in-tab]')) tab.setAttribute('aria-pressed', String(tab.getAttribute('data-sign-in-tab') === name));
}

export function startSignIn(root, hash = '') {
  for (const tab of root.querySelectorAll('[data-sign-in-tab]')) {
    tab.addEventListener('click', () => showPart(root, tab.getAttribute('data-sign-in-tab')));
  }
  showPart(root, hash === '#signup' ? 'signup' : 'login');
}

// Says that the account is being made while the login kit waits for the backend's answer. The kit
// marks its own status with the class `pending` for that time, and that status is not shown here.
// `Observer` is the browser's MutationObserver.
export function watchSignUp(root, { Observer }) {
  const [state] = root.querySelectorAll('[data-sign-up-state]');
  const [line] = root.querySelectorAll('[data-sign-up-busy]');
  if (!state || !line) return;
  const write = () => {
    const busy = (state.getAttribute('class') ?? '').split(/\s+/).includes('pending');
    line.textContent = busy ? line.getAttribute('data-sign-up-busy') : '';
  };
  new Observer(write).observe(state, { attributes: true, attributeFilter: ['class'] });
}

// The sign-in page's address with a place to go afterwards: the one it was opened with, or `home`.
export function withReturn(href, home) {
  const address = new URL(href);
  if (!address.searchParams.has('returnTo')) address.searchParams.set('returnTo', home);
  return address.href;
}
