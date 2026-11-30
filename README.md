# Prince B Realty Consult website and staff dashboard

This repository contains **static frontend files only**. The Pages workflow builds
the public site, property pages and `admin/` into `dist/`, published under
`/prince-b-realty-consult/`. See the SEO/deployment instructions below before switching
an existing branch-based Pages deployment.

- Public website: https://jaydeladem.github.io/prince-b-realty-consult/
- Staff sign in: https://jaydeladem.github.io/prince-b-realty-consult/admin/login.html
- Staff dashboard: https://jaydeladem.github.io/prince-b-realty-consult/admin/index.html
- WCM API: https://prince-b-wcm-backend.onrender.com/api/v1
- Backend source: https://github.com/Sir-Ob-00/prince-b-wcm-backend

## API and frontend configuration

`js/config.js` is the single API base configuration, shared by public pages and
the dashboard. The base includes `/api/v1` once; callers append `/properties`,
`/services`, `/gallery`, `/faqs`, `/auth/...` or `/admin/...`. Never add database URLs, passwords,
API keys or backend secrets to this repository.

Property cards and gallery read published content from Render. Production builds also
render properties and published FAQs into HTML; the FAQ client enhances its embedded
snapshot. Services include reviewed company information and can refresh from Render
when that endpoint is available.
Images retain their existing HTTPS/project-relative paths. On localhost, PrinBot
posts to `http://127.0.0.1:8000/chat`; GitHub Pages continues to use the separately
deployed service at `https://property-chatbot-89ed.onrender.com/chat`.

## Static admin routing

`admin/config.js` derives the project path from its own script URL. Assets are
relative, so login CSS, scripts, logo and images load under the GitHub Pages project
path. The dashboard uses query routing that works without Express rewrites:

| Screen | URL suffix |
| --- | --- |
| Overview | `admin/index.html` |
| Properties | `admin/index.html?view=properties` |
| Services | `admin/index.html?view=services` |
| Gallery | `admin/index.html?view=gallery` |
| FAQs | `admin/index.html?view=faqs` |
| Users (super admin) | `admin/index.html?view=users` |
| System logs (super admin) | `admin/index.html?view=logs` |

Editor links add `&new=1` or `&edit=<id>`. Services can be added, edited, reordered,
published, unpublished or deleted; their icon, title and description are managed
in the dashboard. Property editors can also upload up to five MP4/WebM videos
(50 MB each); published videos appear with playback controls on property details.
The listing type can be set to For Sale or For Rent, and the matching label
appears on property cards and details.
Refreshing stays on the same static file.
Staff credentials and role checks are validated by the separate backend; public
HTML or a hidden navigation item never grants access.

## Credentialed authentication: backend deployment prerequisite

The API requests use `credentials: include` and retain the existing session + CSRF
flow. The backend must deploy the accompanying cross-site-auth change before this
frontend is merged to main. Required server behavior:

- Allow exact origin `https://jaydeladem.github.io` (no repository path).
- Set `Access-Control-Allow-Credentials: true`; allow GET, POST, PATCH, DELETE and
  OPTIONS, plus Content-Type and X-CSRF-Token headers.
- Use persistent server-side sessions with HttpOnly, Secure, SameSite=None,
  Partitioned cookies in production, behind Render's trusted HTTPS proxy.
- Keep CSRF checks on every write. Cookie attributes on sign-out must match.

The login page checks that an anonymous CSRF session survives a second request,
then checks that the authenticated session survives sign-in. If the browser refuses
the cross-site cookie, it displays a clear error rather than pretending sign-in
succeeded. Some browser privacy policies block even partitioned cross-site sessions;
those browsers need a permitted site exception or a same-site/custom-domain setup.
No bearer token is written to localStorage and no CSRF protection is removed.

Render settings remain in the backend service: `NODE_ENV=production`, its existing
`DATABASE_URL` and `SESSION_SECRET`, `PUBLIC_API_URL=https://prince-b-wcm-backend.onrender.com`,
`PUBLIC_SITE_URL=https://jaydeladem.github.io/prince-b-realty-consult/`, and
`CORS_ORIGINS=https://jaydeladem.github.io` (optionally explicitly allowed local origins).
Before publishing this frontend update, deploy the backend services API and run
its `npm run migrate` and `npm run seed` commands. The seed inserts the seven
existing services without overwriting later staff edits.

## Development and verification

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run preview
```

Open http://127.0.0.1:8765/prince-b-realty-consult/ or its `admin/login.html` page.
On localhost, the frontend uses the WCM API at `http://127.0.0.1:3000/api/v1`.
GitHub Pages uses the deployed WCM API at `https://prince-b-wcm-backend.onrender.com/api/v1`.
Allow the exact preview origin in the local backend's CORS configuration. No Python
server is required.

Tests cover project-subpath assets/navigation, API prefixes, safe public content,
filters, details/gallery, static dashboard routes, mocked login/refresh/sign-out,
CSRF headers, cookie-block detection and unchanged PrinBot configuration. Real
browser cookie enforcement and real staff CRUD must also be checked with staff
credentials after the backend PR is deployed.

`_config.yml` is retained for legacy branch/Jekyll previews. Production must use the
Actions workflow below; branch publishing does not generate property pages or the sitemap.
The old tracked backend was removed; ignored local remnants can remain on developer machines.

## SEO audit and canonical URLs

Audit on 2026-11-30: no Pages workflow was checked into this checkout; `_config.yml`
described direct static/Jekyll publishing. Public pages had basic titles, several
lacked descriptions, and none had canonicals or Open Graph metadata. Details loaded
only in JavaScript at `property-details.html?id=<slug>`; these were also the API's
public URLs. The property editor already treats a slug as permanent after creation.

All seven indexable public pages now contain a unique title, description, absolute
canonical, Open Graph and Twitter metadata. The homepage canonical ends in `/`,
not `index.html`. Metadata uses the existing Ghana/Ashaiman office information and
services documented in the site/FAQs: valuation, buying and selling, registration,
investment appraisal, market research and mortgage brokerage. The live public
`/services` endpoint returned HTTP 404 during the audit (an existing backend deployment
issue); SEO generation does not change the service loader or silently substitute its content.

`tools/build.cjs` fetches the public WCM `/api/v1/properties`, individual
`/api/v1/properties/<slug>` and `/api/v1/faqs` endpoints. The initial live build found four published
slugs: `house-1` (East Legon), `apartment-1` (Spintex), `residential-plot` (Tema),
and `land-1` (Oyibi). This audit list is not a production fallback or a hardcoded feed.

Each published property is generated at `properties/<slug>/index.html`, with a
self-canonical URL such as:

https://jaydeladem.github.io/prince-b-realty-consult/properties/house-1/

The existing detail template and CSS supply the layout. Its title, description,
location, price, availability, photographs, features, videos and enquiry links are
present without browser JavaScript. Listing-specific metadata uses the real primary
photograph. Embedded JSON is escaped safely; client code enhances the existing markup
with thumbnails, optional USD estimates and the unchanged chatbot, without requiring
another property API fetch to show the page. Older API records without `listing_type`
retain the existing sale default; optional videos may be absent.

Home/catalogue cards are also rendered at build time for crawlable links. The
generated `js/property-routes.js` maps published slugs and IDs to their canonical
paths. Runtime cards and compatible PrinBot listing links use those routes. Newly
published properties not in the last artifact can still use the legacy detail page
until the next build. Existing query links remain supported and use `location.replace`
to reach a generated page when available. GitHub Pages cannot send per-query HTTP
301 redirects or distinct initial HTML for query strings; the legacy page is
`noindex, follow`, excluded from the sitemap, and includes a no-JavaScript list of
canonical property links. Admin HTML is also `noindex, follow`; session/CSRF checks
and login protections are unchanged. Noindex is not access control.

## Build, deployment and listing updates

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd run verify:seo
npm.cmd run preview -- --dist
```

The build requires access to the production public WCM API. Preview serves the
artifact at http://127.0.0.1:8765/prince-b-realty-consult/ (local optional price/chat
services still use the existing localhost configuration). Only allowlisted HTML,
`admin/`, `css/`, `js/`, `images/`, generated property pages, sitemap and `.nojekyll`
are deployed. Development files and backend remnants are not copied.

To enable production deployment:

1. Merge these changes to `main` (the repository's existing default branch).
2. In repository **Settings → Pages → Build and deployment**, select **GitHub Actions**.
   Disable any separate branch/Jekyll or duplicate Pages deployment workflow. This
   prevents a source-only deployment bypassing generation and validation.
3. Run **Actions → Build and deploy GitHub Pages → Run workflow** on `main`, and
   confirm both build and deploy succeed. The workflow publishes `dist/` only.

Rebuild triggers are pushes to `main`, manual workflow runs, an hourly schedule at
minute 17 UTC, and `repository_dispatch` with event type `wcm-content-changed`.
Publishing, editing, unpublishing or deleting a listing in WCM does not push this
repository. The hourly schedule is the implemented fallback; GitHub schedules may
be delayed or disabled after inactivity, so use a manual run for immediate updates.
The dashboard's live API views update independently of the generated SEO pages.

For immediate automated updates, configure the **backend**, after a successful
property publish/edit/unpublish/delete transaction, to POST to
`https://api.github.com/repos/JayDeladem/prince-b-realty-consult/dispatches` with
JSON `{"event_type":"wcm-content-changed"}` and an authorized server-side GitHub
credential. Keep that credential out of frontend code. This repo supplies the
receiver; the backend hook is not installed by these frontend changes. See
[GitHub's repository dispatch API](https://docs.github.com/en/rest/repos/repos#create-a-repository-dispatch-event).

Every build validates the entire published array, required fields, unique safe
slugs/IDs, media URLs, and matching detail responses. It re-reads the catalogue to
reject publish/edit races. Timeouts, non-success responses, non-array/paginated
payloads, missing fields or inconsistent details stop deployment clearly. There is
no snapshot fallback. The API contract must return the full public array; a server
that silently returns a consistent but truncated array without a count/pagination
signal cannot be detected by any client. If pagination is introduced, update this
contract before deploying it. An intentionally empty published array is valid.

Output is built from scratch in staging and verified before replacing `dist/`.
Successful rebuilds remove unpublished/deleted property directories and sitemap
entries. Published sold/reserved properties remain indexable with their availability
shown; publication status, not sale status, controls generation. If any check fails,
the upload/deploy job does not run and the currently deployed site stays live.

`tools/verify-seo.cjs` parses the packaged HTML **without running JavaScript**. It
checks unique titles, descriptions, exact canonicals, Open Graph/Twitter images,
visible property content, features, sitemap equality, noindex exclusions and local
navigation/asset targets under the project subpath. Regression tests exercise API
failure/incompleteness, publication races, unpublishing, empty catalogues, escaping,
offline detail enhancement, thumbnails and PrinBot. Existing frontend tests cover
the admin authentication/CSRF flow and public functionality. Social-platform preview
rendering and real browser authentication remain separate deployment checks.

## Robots and Google Search Console

The domain-root https://jaydeladem.github.io/robots.txt returned HTTP 404 during the
audit. This project deploys only below `/prince-b-realty-consult/` and cannot write
that root URL. A project-local `robots.txt` would not control crawling, so none is
relied on. Root robots rules would require control of the separate user-site repo
`jaydeladem.github.io`. Keep admin pages crawlable so crawlers can see `noindex`.
See [Google's robots.txt location rules](https://developers.google.com/crawling/docs/robots-txt/create-robots-txt).

After deployment:

1. Verify a Search Console **URL-prefix property** for
   `https://jaydeladem.github.io/prince-b-realty-consult/`, using an available ownership
   verification method. If using Google's HTML verification file, add that exact
   file to the build allowlist; a file placed only in the source root is not deployed.
2. Confirm the public sitemap returns HTTP 200:
   https://jaydeladem.github.io/prince-b-realty-consult/sitemap.xml
3. In that property's **Sitemaps → Add a new sitemap**, submit `sitemap.xml` (or the
   full URL above). Inspect the result and address any fetch/parse errors.
4. Use URL Inspection on a canonical property URL to confirm Google's fetched HTML
   contains its title/description and declared canonical. Check back for indexing;
   sitemap submission does not guarantee inclusion.

The sitemap includes only the seven canonical public pages and currently published
properties, with API `updated_at` values used for property `lastmod`. It excludes
admin, query links, `index.html` aliases and unpublished records. See
[Search Console's sitemap submission instructions](https://support.google.com/webmasters/answer/7451001)
and [GitHub's custom Pages workflow requirements](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## AI search discoverability and verification

`content/company.json` records the company facts and their provenance. Service
descriptions were checked against the company's published Services page on
2026-11-30 and the approved FAQ entries referenced in that file. The source
`services.html` now gives direct, visible answers about available services,
valuation requests, property/land buying enquiries, the Ashaiman office, the
need to confirm assistance in a preferred area, and telephone/WhatsApp/email.
It does not claim guaranteed land acquisition, nationwide coverage or a specific
service area just because a property is listed there. Keep these company statements
and the manifest in sync when approved company information changes.

Build-time service cards use these reviewed descriptions and retain the existing
card layout. The public service API still refreshes cards when available; a failed
refresh retains the generated approved content. The dashboard and its service API
remain unchanged. Published FAQs are fetched from WCM, validated and rendered as
native HTML accordions; the answers can be opened without JavaScript. Their embedded
snapshot also allows normal keyboard/hash enhancement without a second FAQ fetch.
An invalid or unavailable FAQ feed now fails the build instead of deploying an
empty or JavaScript-only FAQ page.

Each generated property includes an explicit property type as well as the name,
location, full description and published asking-price text. Price-on-request text
is retained if that is what WCM publishes. Active properties appear as ordinary
linked cards; other published properties have ordinary links in a separate list
on the Properties page, so sold/reserved publication pages remain discoverable.
All their canonical URLs, Services and FAQs are checked against the sitemap.
The HTML checks run with browser JavaScript disabled.

OpenAI identifies `OAI-SearchBot` as its search crawler. Allowing it is distinct
from allowing `GPTBot`, the training crawler. See the
[official crawler documentation](https://developers.openai.com/api/docs/bots).
No training-crawler preference was changed by this work.

The live audit on 2026-11-30 found:

- `https://jaydeladem.github.io/robots.txt`: HTTP 404, with no published robots rule
  blocking OAI-SearchBot. No root rule needs changing based on that response.
- Public Services: HTTP 200 for an OAI-SearchBot user-agent request. This is an HTTP
  smoke test from this environment, not a request from OpenAI's crawler IP ranges.
- Production still serves the earlier legacy Pages deployment. The generated
  sitemap and canonical property directories are not deployed yet.
- The current authenticated GitHub account has push permission but no repository
  admin/maintain permission; Pages reports `build_type: legacy`, source `main:/`.
  An owner must select **Settings → Pages → GitHub Actions**, and the code must be
  merged/deployed before a post-deployment citation test can be reported.

After a successful deploy, run:

```powershell
npm.cmd run verify:seo
npm.cmd run verify:public
```

`verify:public` reads the local verified sitemap, checks the effective domain-root
robots response, then requests every canonical public URL and the deployed sitemap
with an OAI-SearchBot user agent. It checks HTTP status, canonicals, noindex headers,
initial service/FAQ/property HTML and exact sitemap coverage. If the root robots
file later changes to HTTP 200, the tool prints it for explicit rule review instead
of assuming permission. If an owner adds rules, allow `/prince-b-realty-consult/`
for OAI-SearchBot and avoid blocking it at the CDN/firewall. Root changes belong to
the separate `jaydeladem.github.io` user-site configuration, not this project.

Search baseline on 2026-11-30: web searches for `"Prince B Realty Consult"
"valuation"`, `"Prince B Realty Consult" "contact"`, and
`site:jaydeladem.github.io/prince-b-realty-consult/ "Prince" valuation` returned no
matching results through the search tool available in this session. No relevant
page citations were observed. These are **pre-deployment search checks**, not
successful post-deployment ChatGPT answer tests or proof that the site is blocked.

After deployment and crawler discovery, use ChatGPT with web search enabled to ask:

1. Does Prince B Realty Consult offer property valuation, and how can I request it?
2. Where is Prince B Realty Consult based, and how can I contact it?
3. What is the published location, type and asking price of its Modern 3-Bedroom House?

Record the question, test date, answer and cited URLs. Expected citations are
`services.html`/`faq.html`, `contact.html`/`services.html`, and
`properties/house-1/`, respectively. A direct URL fetch, a crawler user-agent test
or reading local files does not establish that ChatGPT Search discovered/cited the
page. Allow crawler/indexing time and repeat; crawlability does not guarantee a
search ranking or citation. The post-deployment question/answer test is pending
the actual production deployment.
