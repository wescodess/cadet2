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

`runtime.mjs`, `pin-artifacts.mjs` and `sanitize-evidence.py` are reused from
`qa/74-admin-containment`. The runtime builds the production server and runs real,
isolated local Convex and PGlite stores. It reads schema/migrations only for
runtime bootstrap. The runtime's copied deployment files stay outside git.

Run every build, server and test command through
`/Users/wesleyukadike/.orchestrate/scripts/cadet2-run`, with
`--out /Users/wesleyukadike/.orchestrate/scratch/cadet2-qa-192-accept-190/`.
Use `lease-run.py` for browser commands: it acquires `--lease qa-190`, retries
lease/high-load refusals every minute for at most 120 minutes, and passes the
native command exit through. New heavy stages and browser cases hold while
load1 exceeds 15.

Set `QA_RUNTIME_DIR`, `QA_EVIDENCE`, `QA_URL` and `QA_BUILD=base|candidate`, then
run `pipeline.mjs`. It records native exits for account creation, reviewed-admin
fixtures, the HTTP/raw matrix and Playwright. The browser config uses Chromium,
light theme, 1440×900 and 390×844, one worker and zero retries. Every browser run
keeps traces, videos and screenshots. Its shared fixture fails console errors,
unhandled exceptions and unexpected HTTP/request failures. Expected 404s, the
ordinary Client's admin-access denial, and documented navigation cancellations
remain explicit.
Both browser journeys also list `ERR_ABORTED` for a Nuxt JavaScript module or
session GET requested before a later explicit document navigation. Request start
times establish which document was being replaced, independent of observer
delivery order. The observer records both timestamps; it still fails current-document
request failures, console errors, exceptions and all other unexpected request failures.

The HTTP matrix adds the normal same-origin header to the malformed auth POST
so it reaches the specified 400. A returned unknown-auth 404 must preserve its
empty body and absent content type. Canonical pages negotiate JSON for
`application/json`; HTML and wildcard requests may use the page renderer.
The raw-target criterion requires JSON for every Accept header.

Cache evidence records document response headers, `requestServedFromCache`,
`fromDiskCache`, `fromServiceWorker`, and Chromium's available BFCache exclusion
events. History URL/outcome observations are retained. This does not inspect
physical cache files or prove behavior in other browsers or intermediaries.

Evidence lives under `/Users/wesleyukadike/.orchestrate/evidence/cadet2/190/`.
The final external report is
`/Users/wesleyukadike/.orchestrate/scratch/cadet2-qa-192-accept-190/accept-190.md`.
Initial setup runs are retained separately from conclusive runs. Local auth and
session credentials in traces/body captures are redacted before handoff. Stop
only processes named by these runtimes' `ready.json` files after testing.
