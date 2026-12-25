// The header's account part: who is signed in. It asks the backend for the signed-in account
// (GET /api/id, with the login cookie) and shows one of two parts the layout holds:
//   [data-account="signed-out"]  the login link, shown until the backend says otherwise
//   [data-account="signed-in"]   the account's name, which leads to the account page
// The name goes into [data-account-name] as text. [data-account-admin], the account tabs' link to
// the admin page, shows only when the backend says the account is an Admin.
//
// The login link names the page it was clicked on (returnTo), so logging in always comes back to
// that page, where the header then shows the name. [data-account-logout] signs out here, with no
// page of its own in between, and the page shows again signed out.

export async function showAccount({ root, client, location }) {
  for (const link of root.querySelectorAll('[data-account-login]')) addReturn(link, location);
  for (const button of root.querySelectorAll('[data-account-logout]')) {
    button.addEventListener('click', async () => {
      button.disabled = true;
      await client.remove('/api/authenticate');
      location.reload();
    });
  }

  const { status, body } = await client.get('/api/id');
  const account = status === 200 && body && typeof body === 'object' && (body.name || body.uid) ? body : null;
  for (const part of root.querySelectorAll('[data-account]')) {
    part.hidden = part.getAttribute('data-account') !== (account ? 'signed-in' : 'signed-out');
  }
  if (account) {
    for (const name of root.querySelectorAll('[data-account-name]')) name.textContent = account.name || account.uid;
  }
  // The link to the admin page shows for an Admin only. It is a way to the page, not its guard:
  // the backend answers the page's data to an Admin and to no one else.
  for (const link of root.querySelectorAll('[data-account-admin]')) link.hidden = account?.is_admin !== true;
  return account;
}

// The login page's address with this page as the place to come back to. On the login page itself
// it is left alone: that page keeps the destination it was opened with.
export function loginAddress(address, location) {
  if (!location?.href) return address;
  const login = new URL(address, location.href);
  if (login.pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, '')) return address;
  if (login.searchParams.has('returnTo')) return address;
  login.searchParams.set('returnTo', location.pathname + location.search + location.hash);
  return login.pathname + login.search;
}

export function addReturn(link, location) {
  link.setAttribute('href', loginAddress(link.getAttribute('href'), location));
}

// What to tell a visitor who is signed in but whom the backend refuses (403). Logging in again
// would not help them. A new mentor's account waits for an Admin, and the backend's own message
// says any other reason, such as a guest account that has expired.
export function refusedText(answer, say) {
  const message = answer.body?.message;
  if (typeof message !== 'string' || !message) return say.failed;
  return /pending verification/i.test(message) ? say.account_waiting : message;
}
