# Ticket 190 independent acceptance

This branch starts at integration commit `169ea01a8243773f2258a13414caba8e304ab0a1`.
The candidate is a separate detached checkout at
`40d13ee840a958ff2040d2ee97a0c810521d3ebd`, PR
<https://github.com/wescodess/cadet2/pull/192>.

The oracles are [issue 190 and its final scope corrections](https://github.com/wescodess/cadet2/issues/190),
`docs/decisions/legacy-surface-removal.md:28/67`, and the candidate's
`docs/agents/admin-rag-youtube-containment.md`, “Private errors and frozen YouTube
conflicts”. `oracles.mjs` quotes their expectations. Implementation source,
diffs and implementation tests supply no expected outcomes.

| Journey | Quoted expectation | Proof |
| --- | --- | --- |
| J190-01 cache and format matrix | “Every error response is `private, no-store`, including errors returned by route handlers.” “Errors the server raises come back as JSON.” | Six targets × three roles × three Accept headers; status, cache, content type and API session markers |
| J190-02 raw targets | “Every non-canonical target ... fails closed to the JSON error.” | Six literal paths × three roles × three Accept headers, using Node's raw HTTP request path |
| J190-03 Client browser journey | “Page error documents may hydrate the caller's own session ... They are `private, no-store`.” “`/api/**` errors never render the HTML error document or embed session data.” | Visible sign-in, page/API URL mistakes, styled page, JSON document, browser cache events and back/forward observations |
| J190-04 admin browser journey | “admitted errors, including 404 page documents and API responses, retain Cache-Control: private, no-store” | Reviewed-admin admission, two unknown private page URLs and an unregistered admin API URL |

The six pre-existing `/admin/**` and `/ai-search/**` HTTP cells are regression
controls. Their base-green result is not new-change proof. J190-04 also includes
the unregistered admin API behavior, which #190 changes. Each UI journey has its
own synthetic account in each viewport; the HTTP journeys use a separate pair.
The existing API control is `GET /api/admin/pathways/:pathwayId`, preserved by
`legacy-surface-removal.md:79` and #74's reviewed acceptance inventory. An absent
pathway yields 404 for the reviewed admin; anonymous and ordinary Client callers
are denied with 401 and 403, as in #74's admission matrix.
`accounts.mjs` creates accounts through visible signup. `fixtures.mjs` reuses
#74's reviewed-admin `rag_admins` row and issuer/subject binding exactly. Operator
imports and public session/token setup occur outside the UI journeys. No provider
request, tunnel, production data or credential is needed.

## Run on dev

Start a fresh production runtime following [#74's setup](../74/README.md), with
a separate runtime and evidence directory and a free set of loopback ports.
After `ready.json` appears, use the same environment for these commands.

```sh
node qa/acceptance/190/accounts.mjs
node qa/acceptance/190/fixtures.mjs "$PWD" "$QA_RUNTIME_DIR"
node qa/acceptance/190/matrix.mjs
pnpm exec playwright test -c qa/acceptance/190/playwright.config.ts
```

Capture the matrix and Playwright exits individually. The browser config uses
Chromium, light theme, 1440×900 and 390×844, one worker and zero retries. The
shared fixture fails console errors, unhandled exceptions and unexpected
HTTP/request failures. Expected 404s and denials are explicit. The observer
records the timing of cancellations for a Nuxt JavaScript module or session GET
started before a later explicit document navigation. It still fails
current-document request errors.

The HTTP matrix adds the normal same-origin header to the malformed auth POST
so it reaches the specified 400. A returned unknown-auth 404 must preserve its
empty body and absent content type. Canonical pages negotiate JSON for
`application/json`; HTML and wildcard requests may use the page renderer.
The raw-target criterion requires JSON for every Accept header.

Cache evidence records document response headers, `requestServedFromCache`,
`fromDiskCache`, `fromServiceWorker`, and Chromium's available BFCache exclusion
events. History URL/outcome observations are retained. This does not inspect
physical cache files or prove behavior in other browsers or intermediaries.

Copy relevant logs outside the runtime and redact evidence with
`python3 qa/acceptance/74/sanitize-evidence.py` before distributing. Stop the
supervisor and remove the disposable runtime. See
[the integration session](../../sessions/74-190-160-integration-2026-12-03.md)
for the historical and current results.
