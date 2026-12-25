# ODIN

The ODIN Diagnostics website. It is its own site, built with the OCS SASS grammar: this kit is
where its layout, pages, scripts and styles go, and `make` copies them to the paths Jekyll builds
from. This file lists what the kit holds as each part is added.

## Who owns what

- The backend (ODIN_Backend, Flask) owns the content: every word, number, image and link a visitor
  reads.
- This kit owns the presentation: layout, SCSS, JS and each page's address.
- No site text or image is kept here. When the backend cannot be reached, a page shows a
  connection error and nothing else.

## Files

| Path | What it is |
|---|---|
| `distribution.json` | Where each source is published. Every destination is an `odin` folder that `.gitignore` covers. |
| `layouts/site.html` | The whole document of every ODIN page: its own head, header, menu and footer, with no OCS top bar. It loads the OCS stylesheet and the theme script, and no font. The menu is built from the pages the backend lists that have an address in `_config.yml`. The footer carries the notice of the device's regulatory status on every page, and the head takes the tab's icon from the backend. |
| `pages/` | One file per page. Each names the ODIN layout and its own address. |
| `data/ui.yml` | The words of the site's own interface: the skip link, the loading line, the error message, the labels of the two menus and the names of the two social networks. Under `app`, `eye-test`, `records`, `admin`, `news`, `vr-news` and `contact`, the words the pages with a script of their own build their parts with. Not ODIN's content. |
| `js/content.js` | Asks the backend for the site basics, the page list, one page and an image's address. |
| `js/bind.js` | Writes content into markup, by the marks listed below. |
| `js/page.js` | Shows one page: loads its content, writes it, names the tab and switches the page's state. It also lists the other pages of the menu as `hubs`, which the home page shows as cards, and calls `onReady` each time a page shows. |
| `js/client.js` | Asks the backend for a signed-in visitor's own data, sends the contact form and saves an Admin's changes, with the login cookie (the template's `fetchOptions`): `get`, `post`, `put` and `remove`. Never throws: every answer is `{ status, body }`. |
| `js/account.js` | The header's account part on every page. Asks `GET /api/id` who is signed in and shows that account's name, whose menu leads to Profile (the account's records page), to Admin (the admin page, shown only when the answer has `is_admin` true) and logs out (`DELETE /api/authenticate`, then the same page again). Signed out, it shows the Login link, which carries the current page as `returnTo` so logging in comes back to it. |
| `js/my-account.js` | The account page: who is signed in, their runs (from `js/records.js`) and log out. An account waiting for an Admin is told so. |
| `js/sign-in.js` | The sign-in page (`includes/sign-in.html`): shows log in or sign up, and says the account is being made while a sign-up is sent. The template's login kit runs the forms. |
| `js/dom.js` | Builds the parts the scripted pages show (elements, a message box, figures, a table), as text, never HTML. |
| `js/eye-test.js` | The eye-tracking demo: three pointer tasks (follow, jump, hold) standing in for smooth pursuit, saccades and fixation. Measures each, scores it the same way as the backend and saves the run to `POST /api/odin/assessments`. A visitor who is not signed in keeps the run in `sessionStorage`; the Log in button comes back to the demo, which offers to save it. |
| `js/records.js` | The signed-in visitor's saved runs from `GET /api/odin/assessments`: figures, a chart of the overall score and a table. |
| `js/admin.js` | The admin page, in OCS tabs (`ocs__tabs`). Accounts: for an Admin, `GET /api/odin/admin`: account and sign-up counts, a chart of sign-ups per day, the latest sign-ups and every account with its runs. An account waiting for verification has an Activate button (`POST /api/user/<uid>/verify`). The other two tabs are the next two scripts. A visitor who is not signed in is sent to the template's login, and one who is not an Admin sees nothing. |
| `js/chat.js` | The chat in the bottom-right corner of every page. It stays hidden until the backend sends its greeting (`GET /api/odin/chat`), then answers questions about ODIN (`POST /api/odin/chat`) with a link to the page that says more, and holds the page's feedback: "Was this page helpful?", Yes or No and an optional note (`POST /api/odin/feedback`). |
| `js/admin-feedback.js` | The admin page's Feedback tab: each page's helpful votes, all its votes and a status from `GET /api/odin/feedback`, and the notes visitors left. |
| `js/admin-messages.js` | The admin page's Messages tab, for triage: the contact form's messages, newest first, from `GET /api/odin/messages/triage?search=&topic=&status=`. A search box (sent on Enter or Search) and Topic (All, then the contact form's four topics) and Status (All, New, Handled, Spam) dropdowns in a `role="search"` form narrow the list; spam stays hidden unless Status is Spam, and the filters are kept through every reload. Tiles show the new and handled counts and how many messages each topic has. Each card shows its status pill and topic badge (`ocs__badge`), and has Mark handled or new again, Mark as spam or Not spam, a Topic dropdown to fix a wrong topic, a private note with its own Save, and Reply by email (a `mailto:` with the subject written). Each sends `PUT /api/odin/messages` with `{id, status}`, `{id, topic}` or `{id, note}` and shows a refusal in its card. Filters that match nothing say "No messages match" with a Clear filters button. The tab's name says how many are new, "Messages (3)". |
| `js/admin-content.js` | The admin page's Site content tab: a form for the site basics, and for the page chosen in a list, a form for its title, description and menu words and one for each section, its items included. Each form sends only the fields that changed (`PUT /api/odin/site`, `/page?name=` or `/section?page=&name=`); an emptied field is sent as `null`, which clears it. A refused save shows the backend's reason beside each field it names and keeps what was typed. |
| `js/admin-updates.js` | The admin page's News and events tab: a form that posts an item (`POST /api/odin/updates`: kind, title, date, and an optional link and summary) and every posted item with a Remove button that asks first (`DELETE /api/odin/updates/<id>`). A refused item shows the backend's reason beside each field. |
| `js/news.js` | The News and events page: the items an Admin posted, from `GET /api/odin/updates?kind=`. The visitor picks All, Events, Press or News in an OCS tab bar; the backend sends that kind with coming items first, and the page shows them under Coming up and Earlier. It says so when nothing is posted, and offers to try again when the backend fails. Above the list a month calendar marks today and every day with an item; picking a marked day shows that day's items, and three buttons move between months. Each item's kind has a small picture. The calendar's layout is `sass/_news.scss`. |
| `js/vr-news.js` | The VR news headlines the backend's web scraper collected from one public page, from `GET /api/odin/resources`, shown on the News page: all of them in its VR news tab and the newest three under ODIN's own items in the All tab. Each is a link to the original article, and the list names the source. The old `/vr-news/` address sends a visitor on to that tab (`/news/?show=vr`). `js/admin-resources.js` is the Admin console's VR news tab: one button that runs `POST /api/odin/resources/sync` and says how many headlines were found and how many were new. |
| `js/contact.js` | The contact page's form: name, email and message, sent to `POST /api/odin/contact` with no account needed. It shows sending (the button waits), sent (a thank-you and a way to send another), the backend's reason beside each field it refused, too many messages, and no connection, and keeps what was typed until the message is sent. |
| `js/tone.js` | Writes `data-odin-tone` (`light` or `dark`) on the html element from the page's real background. The styles use it to turn the black logo white on a dark theme. The backend's `logo_light` is not used: its mark is black, so it is lost on a dark ground. |
| `js/santa.js` | A small pixel Santa that follows the pointer, on every page but the demo. It shows only while the visitor's theme is the Christmas one, and the Pixel Santa switch on the Preferences page turns it off. |
| `js/season.js` | Says whether the page is wearing the Christmas theme: the three colours the OCS theme script writes on the html element are the Christmas preset's. Any theme with those colours counts, so the AI theme's Christmas suggestion does too. |
| `sass/` | The kit's styles. `main.scss` imports the partials; `_tokens.scss` holds the sizes, the spaces and the colour aliases. The aliases for the shared pieces (`--panel`, `--ui-border`, `--text-muted`) are marked important, because the theme script writes its own values for them on the html element. The ODIN look (a visitor with no saved theme, `data-odin-default` in `_site.scss`) has two grounds made from the theme's own: the page, and one step up for a band, a card and a box. |
| `tests/` | Node tests. Run `node --test _projects/systems/odin/tests/*.test.mjs` from the repo root. |

Edit the sources here. Never edit a published copy.

## How a page gets its content

1. `_config.yml` lists each page's address under `odin.routes`, by the name the backend gives the
   page. A page file's `permalink` is one of those addresses. The layout finds the page's name
   from it.
2. The layout's script hands `pythonURI` from `assets/js/api/config.js` to `createContent`, and
   calls `startPage`. `pythonURI` is `http://localhost:8587` on localhost and
   `https://odin-api.opencodingsociety.com` on the deployed site. `config.js` is the
   template's file and every page of this site reads it, so a template page that signs in or
   saves something also talks to the ODIN backend.
3. `startPage` asks for `/api/odin/site`, `/api/odin/pages` and `/api/odin/page?name=<name>` at
   once, and writes the answers into the marked places of the whole document.
4. The page has three states, on parts marked `data-odin-state`: `loading`, `error` and `ready`.
   One shows at a time. Everything is written, or nothing is: content with a missing value the
   page asks for shows the error state, the same as a backend that is down. The error state has a
   button that tries again.

A mark is a data attribute whose value is a path into the content: `site.<key>` (the site basics),
`page.<title|description|tab>`, `menu` (the pages with menu words and an address here),
`pages.<page name>.<name|title|menu>` (any page with an address here, for a link from one page
to another) and `sections.<section name>.<part>`.

| Mark | What is written |
|---|---|
| `data-odin-text` | The element's text. |
| `data-odin-paragraphs` | The element's text, one `p` for each paragraph of the value. |
| `data-odin-src`, `data-odin-alt` | An image's address (from its file name) and its description. |
| `data-odin-image-href` | A `link` element's address, from an image's file name. The tab's icon. |
| `data-odin-content` | A `meta` element's content. |
| `data-odin-href` | A link to another site. Only an `https` address is accepted. |
| `data-odin-tel`, `data-odin-mail` | A link that opens the phone app or the email app, from a phone number or an email address. Text that makes no clean address gets no link and still shows. |
| `data-odin-route` | A link to one of this site's pages, from the page's name. |
| `data-odin-current` | `aria-current="page"` on the link of the page being shown. |
| `data-odin-if` | Shows the element only when the content has the value. Use it for a part a section may not have. |
| `data-odin-each` | Repeats the element's `template` once for each item of a list. Inside it, `item.<part>` reads from that item. The list element takes no other mark. |

Values go in as text and attributes, never as HTML.

Two choices that differ from other kits, and why:

- `content.js` is the kit's own client. Login's `Backend` has no time limit, and a page here must
  give up on a backend that never answers and show its error state.
- The content is public, so it is asked for with `credentials: 'omit'` and no extra headers, not
  with the shared `fetchOptions`. That sends no login cookie for a public page and needs no CORS
  preflight, which halves the requests a page makes.

## Pages

| Page file | Address | Shows |
|---|---|---|
| `pages/home.md` | `/` | The opening: a short tag, the mission as the headline, two buttons (the demo, and the contact form with Pilot picked) and the drawn eyes that follow the mouse, over the dimmed headset photo; the site's name is the page's heading for screen readers. The mission and the four steps are the product page's own sections (`odin_borrow: [product]`, so the backend keeps one copy). Then "Explore ODIN": a card for every hub page with its sign, its name and its description, the whole card a link. Then "Bring ODIN to your team": three steps from asking to a pilot, in words from `data/ui.yml`, and the same two buttons. Then the proof and the steps of an assessment. |
| `pages/marketing.md` | `/marketing/` | A hub to scroll, the concept marketing plan: the opening beside the headset photo, who it is for, the message, its pillars, the channels, the funnel from first look to pilot, and the metrics. |
| `pages/about.md` | `/about/` | The page title, the page's one line, the lens photo as a band across the page, the mission's paragraphs, the team as cards with everything showing (each person's photo, name, job, what they studied, their background, their work at ODIN and a LinkedIn link), what the concept site is and what data it keeps. |
| `pages/product.md` | `/product/` | What the headset does, one link to the demo's page, how an assessment goes, why the eyes, the figures, a card for each buyer with "Request a trial" (Contact with `?trial`, which checks the trial box), a line for parents and coaches, and where ODIN is now, right above the full notice. |
| `pages/demo.md` | `/demo/` | The eye-tracking demo on its own page (`odin_app: eye-test`, the backend's `eye_test` page): what it is, the line that it is not a medical test, the demo, its three tasks and the full notice. Not in the top menu: Product and the account page link to it. |
| `pages/account.md` | `/account/` | The signed-in account: its details, its saved runs and log out (`odin_app: my-account`). Profile, Preferences and Admin are tabs across its pages. |
| `pages/admin.md` | `/admin/` | Not in the site menu: an Admin reaches it from the account menu. The page title and line, and the admin console (`odin_app: admin`): accounts, messages and site content, which the backend sends and takes only from an Admin. |
| `pages/not-found.md` | `/404.html` | What a visitor sees at an address the site does not have: the backend's words and a button home. |
| `pages/contact.md` | `/contact/` | The page title, the line under it, phone, email and address as a list of named facts, the contact form (`odin_app: contact`), and the EvoNexus logo with its link. |

The top menu stays flat: one plain link per page and no dropdowns, on a computer and on a phone. A new page gets its own link in `odin.menu` in `_config.yml`, and a page with several parts links to them from inside the page.

Pages use the shared OCS pieces where one does the job: `ocs__stack` for things one under
another (a page's title and the line under it, running text, the home page's opening words, the
loading and error messages), `ocs__split` for two things side by side, `ocs__lead`, `ocs__btn`,
`ocs__badge` (the short line above a heading), `ocs__image-frame` (a photo), `ocs__facts`
(named facts, one `div` with a `dt` and a `dd` to each), `ocs__callout` (the regulatory notice,
the demo's warning and every message the demo, records and admin pages show), `ocs__loading`
(the loading, error and no JavaScript messages), `ocs__hub-grid` and `ocs__hub-card` (the home
page's card for each page), `ocs__card` (the featured demo and the admin page's latest sign-ups),
`ocs__entity-list` (named things as cards), `ocs__links` (a row of buttons, and the way on to the
next page as an `ocs__btn`), `ocs__stats` (figures), `ocs__table-wrap` with `ocs__table`,
`ocs__field`, `ocs__label` and `ocs__input` (the contact form and the admin page's forms),
`ocs__grid--col2` (the form's name and email side by side), `ocs__tabs` (the admin page's tabs)
and `ocs__status-pill` (a message's status).
The kit's SCSS adjusts some of them for these pages, always under `.odin`: each side of a split
keeps its own height, facts are one to a row with a thin rule between them instead of cards three
across, the notice is at the page's text size and colour, and the hub cards fill a row and carry
their number. `_tokens.scss` points the shared pieces' `--panel`, `--ui-border` and
`--text-muted` at the kit's theme-mixed shades, so they read in every OCS theme.

The kit's own parts, for what OCS has no piece for, are in `sass/_content.scss`:
`odin__page-head` (the space around a page's title), `odin__band` (a photo as a band across the
page), `odin__figures` (with `ocs__facts`: numbers as the named facts, set large), `odin__prose`
(the width and space of running text), `odin__partner` with `odin__partner-logo` (another
organisation's logo and its link), `odin__section` (a part of a page with its own heading) and
`odin__aside` (a line that belongs to what is above it). The home page's own part is
`odin__opening`, in `sass/_home.scss`. `sass/_hub.scss` has `odin__hub-head`, `odin__feature`,
`odin__steps` (numbered steps) and `odin__visually-hidden`; `sass/_app.scss` has the demo's box,
the charts and `odin__stat-unit` (what a score is out of).
`sass/_site.scss` has the About page's team: `odin__team` (the list of people, two cards to a
row) and `odin__person` (one person's card, always open), with `odin__person-photo` (a square
photo beside the name), `odin__person-head` (the name and the job badge), `odin__person-facts`
(with `ocs__facts`: what they studied, their background and their work) and
`odin__person-links` (their LinkedIn link along the bottom).

## Styles

- Markup uses the OCS grammar (`ocs__` classes) first. A class of the kit's own is `odin__name`,
  written the same way: block, `-part`, `--variant`, then plain modifier words.
- Every rule is under `.odin`, the class on the page's `body`. The kit's SCSS is part of the
  site-wide stylesheet, so the scope keeps it off other pages.
- Colours and type: no new colours and no new fonts. Every colour and the typeface come from the
  OCS theme (`--pref-*`), its default or the one a visitor picks. `_tokens.scss` maps them to the
  `--odin-*` aliases the other files use, and no file names a colour or a typeface.
  `tests/sass.test.mjs` checks contrast in every OCS theme.
- No inline styles, no style blocks, no CSS files.

## What the site publishes

This repo began as the OCS portfolio template, which holds its own pages, lessons, games and
media.

- The template's pages are kept and build with the site (Aryan's call, To_Ryden_05 fix 9).
  Four of them would take an address an ODIN page has: `index.md` (`/`),
  `navigation/about.md` (`/about/`), `404.html` and `navigation/authentication/admin.md`
  (`/admin`, which is ODIN's `/admin/` with the last slash left off). Those stay in the repo but are in the
  `exclude` list of `_config.yml` until Aryan decides where they go.
- `_projects/.makeprojects` registers this kit and the template's two account kits,
  `systems/login` and `systems/profile`. The template's other kits are commented out there, not
  deleted.
- Sign-in is the template's own: its pages at `/login`, `/logout` and `/profile`, its scripts
  and its styles, with nothing of ODIN's added. The template's `/signup` and `/guestlogin`
  pages are left out of the build: they send a visitor's name and password to the template's
  Spring server whatever `spring` says. A visitor signs up on `/login`. The student path there
  needs `google_client_id` in `_config.yml`, which this site does not have yet; the mentor
  path asks Flask alone. The ODIN header links to `/login`, by the
  address under `odin.account` in `_config.yml`. `spring: false` there makes sign-in ask Flask
  only, since ODIN has no Spring backend. The login page sends a visitor back to the ODIN page
  they came from. The header does not show who is signed in; the template's top bar on the
  account pages does, with Profile and Logout.
- A visitor picks a colour theme on the template's own Preferences page, at `/dashboard`, which
  the ODIN header also links to. That page saves the theme in the browser, and
  `assets/js/user-preferences.js`, which the ODIN layout loads, applies it on every ODIN page.
  The page is the template's whole dashboard, not only a theme picker, and it asks the
  template's Spring server who the visitor is whatever `spring` says. A visitor who is not
  signed in to Open Coding Society gets no answer there, and the theme stays in the browser it
  was picked in. One who is signed in there has the theme saved to that account, not to ODIN's
  backend.
- The `exclude` list also leaves out the tooling and the template's own scripts, styles and
  media that ODIN's pages do not use. The files stay in the repo untouched, so an upstream sync
  still applies.

`tests/site.test.mjs` checks that the template's pages build, that the four above stay out of
the build, that no page under `navigation` takes an ODIN page's address, and that nothing ODIN's pages or the account pages need is left out.

After changing which kits are registered, remove the copies the old ones published:
`git clean -fdX -- navigation _includes/projects _layouts/projects _data/projects _plugins/projects assets/js/projects assets/css/projects assets/js/login assets/js/api _sass/projects images/projects _posts/projects`,
then `make`. Do not use the publisher's `clean` action for a template kit: some of them publish
over tracked files, and it deletes those. The two account kits are such kits, and `make clean`
runs that action for every registered kit: after it, `make` publishes the files again, or
`git checkout -- .` brings them back.

## Where the site is served

- Deployed: `https://odin.opencodingsociety.com/`, at the root of the address. Two things make
  that so, and they belong together. The custom domain is set in the repository's settings,
  under Pages. The `CNAME` file at the repo root tells the Pages workflow
  (`.github/workflows/jekyll-gh-pages.yml`) to build with an empty baseurl. GitHub itself does
  not read the file. With only one of the two, pages load without their styles and scripts.
- Localhost: `http://localhost:4500/ODIN_Frontend/`, from `baseurl` in `_config.yml`.

`tests/domain.test.mjs` checks the file and the workflow step. The setting cannot be tested
from here.

## Build

```bash
make                                    # whole site on http://localhost:4500
make -C _projects/systems/odin build    # this kit only, after make has run once
```
