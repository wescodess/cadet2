# Ticket 74 independent acceptance

QA branch `qa/74-admin-containment` starts at integration commit
`407b7445dc3ea48c5a259e449c8f5d118d48a416`. The application artifacts come from
separate detached checkouts of that base and candidate
`f2c7d7599cab3c9f1226da76fd89562fed5c40c9` (PR 159).

The expected behavior comes from ticket [74](https://github.com/wescodess/cadet2/issues/74),
spec [72](https://github.com/wescodess/cadet2/issues/72),
`docs/decisions/legacy-surface-removal.md`, the candidate's
`docs/agents/admin-rag-youtube-containment.md` contract, the preserved-admin and
N06/J10/PA-10/11 rows in `qa/plans/portals-pilot.md`, and the deferred
`qa/sessions/28-out-of-scope-74.md` finding. See `oracles.ts` for quoted assertions.
`GLOSSARY.md` distinguishes cadet2 administration from Practice administration
and professional authority. `DESIGN.md` requires honest disabled/error states.
The implementation's tests, source handlers and diff are not acceptance oracles.

| Criterion | Independent quoted expectation | Proof |
| --- | --- | --- |
| Current narrow authority | #74: “Guard all ten RAG source exports, source submissions/counts and AI Search page/API before reads/provider calls” | J74-01, HTTP/direct Convex matrix and removed-bootstrap probes |
| Review binding | Contract: “the binding must match the JWT issuer and contain a non-future review time and operator evidence reference” | Reviewed, legacy, wrong-issuer, future-review, empty-evidence, tokenIdentifier and email-only cells |
| Preserved functions | #72: “existing pathway/rules and evidence-source maintenance preserved”; bounded diagnostics without raw Client data | J74-01, J74-04 and admitted API-family controls |
| Private response errors | Contract: “admitted errors, including 404 page documents and API responses, retain Cache-Control: private, no-store” | J74-02 and all admitted HTTP matrix responses |
| Frozen YouTube actions | Contract: “HTTP 409 Conflict”; “YouTube source actions are frozen”; “data.code: YOUTUBE_FROZEN” | J74-05 UI actions, separate seven-action HTTP probes and before/after data |
| AI Search and planner off | J10 step 5: “Planner hard-off/AI Search admin-only off ... no hidden public/portal recovery fallback” | J74-03, J74-04, direct API probes |
| Deferred S4 | #72 L230: “Console errors, unhandled exceptions and unexpected failed requests fail” | Mandatory browser fixture on every J74-01 denied deep link and all other UI journeys |
| Meaningful red/green | #72 L229: “each new journey meaningfully red on base and green on candidate” | Separate base/candidate JSON results; setup errors and base-green cases are never promoted to change proof |

Every account is synthetic and created through visible signup. Each UI journey
uses its own account in each viewport; separate `probes` accounts belong to the
security matrix. Operator imports are fixture setup, outside UI journeys. The
deployed schema/function metadata supplies only valid fixture/argument shapes;
the quoted contracts supply all expected outcomes. API probes remain separate
from UI paths. Neither app source nor shipped registrations are changed.

## Run on dev

Use a frozen install, a Playwright Chromium install and a disposable synthetic
runtime. Choose unused loopback ports (Convex uses two consecutive ports).
Leave database and provider variables unset. Use the local auth variables
documented in `docs/agents/quality-bar.md`. The runtime uses an anonymous local
Convex deployment and PGlite. It copies deployment inputs to a new private
directory outside the worktree. To use an existing Convex binary, set
`QA_CONVEX_BINARY` and its matching `QA_CONVEX_VERSION`.

```sh
export QA_RUNTIME_DIR=/external/private/new-runtime
export QA_EVIDENCE=/external/evidence/74
export QA_APP_PORT=4374 QA_CONVEX_PORT=4474
export QA_URL=http://127.0.0.1:4374 QA_CONVEX_URL=http://127.0.0.1:4474
export QA_BUILD=candidate
node qa/acceptance/74/runtime.mjs "$PWD"
```

Keep the runtime process in its own terminal. Wait for the runtime's
`ready.json` before running the following in another terminal with the same
environment. Set `QA_REUSE_BUILD=1` only for a successful production build at
the same application pin.

```sh
node qa/acceptance/74/pipeline.mjs
```

The pipeline provisions synthetic accounts through signup, installs reviewed
operator fixtures, inspects the retained-source controls, and runs all 30
Chromium cases with one worker and zero retries. The viewport sizes are 1440×900
and 390×844 in light theme. It compares before/after frozen-source snapshots,
runs anonymous HTTP, signed-in HTTP, direct Convex and old-worker probes, and
records each child exit in the runtime directory. For the browser cases alone
after setup, run `pnpm exec playwright test -c qa/acceptance/74/playwright.config.ts`.

Copy selected runtime logs into the evidence directory and run
`python3 qa/acceptance/74/sanitize-evidence.py` with both directory variables
set. Stop the supervisor and its services, then remove the disposable runtime.
The preserved historical run is cited in
[the integration session](../../sessions/74-190-160-integration-2026-12-03.md).

The reviewed-admin control for an unregistered API path checks JSON and HTML
Accept headers for session, profile or admin data. The broader cache criterion
for those paths belongs to #190. Cancelled document navigations and named auth,
permission and build-manifest GETs remain in the browser evidence. Hydration
errors fail the journey. The workforce role and deployed provider behavior
remain outside this fixture.
