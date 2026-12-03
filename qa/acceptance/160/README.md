# Ticket 160 acceptance

Independent oracles are #160, parent #72, DESIGN.md and its dated amendments,
GLOSSARY.md, the approved Relay record, the token files and the A11Y/PA-10/11
profiles in the portal QA plan. UI actions use accessible roles and names.
Computed styles and axe are diagnostics. The QA dev layer disables Nuxt DevTools so the whole-document axe scan covers the specimen without the development-only overlay recorded in the [build check](../../../docs/design/system/build-check/README.md#accessibility).

## Run on dev

Start a fresh production runtime following [#74's setup](../74/README.md) with
`QA_MODE=production` and `QA_AUDIT_FIXTURE=1` set for the supervisor. With the
same loopback URLs and private runtime directory, set the account file path and
create synthetic Client and reviewed-admin identities and populated audit
history before running the production journeys.

```sh
export QA_ACCOUNTS="$QA_RUNTIME_DIR/accounts.json"
node qa/acceptance/160/accounts.mjs
node qa/acceptance/160/grant.mjs "$QA_ACCOUNTS" "$PWD" "$QA_RUNTIME_DIR/self-hosted.env"
node qa/acceptance/160/seed-audit.mjs "$PWD" "$QA_RUNTIME_DIR"
node qa/acceptance/160/admission.mjs
node qa/acceptance/160/artifact.mjs "$PWD" "$QA_EVIDENCE/specimen-artifact.json"
pnpm exec playwright test -c qa/acceptance/160/playwright.config.ts --grep 'J160-(02|04|07|12)'
```

For the development specimen, start the same supervisor with `QA_MODE=dev`,
a fresh runtime directory, and separate evidence. Point `QA_AXE` at an
`axe-core` browser bundle (`axe.min.js`; integration tested with 4.14.1).
After the runtime reports ready, warm the actual specimen in Chromium before
starting the suite. The QA dev layer uses portable polling and bundles generated
Convex imports for the development server. Production checks serve the compiled
artifact without that layer.

```sh
node qa/acceptance/160/inspect.mjs
pnpm exec playwright test -c qa/acceptance/160/playwright.config.ts --grep 'J160-(01|03|05|06|08|09|10|11)'
```

The matrix uses 1440×900 and 390×844 Chromium, light preference, one worker and
zero retries. J160-10 runs both viewport profiles at 320 CSS px. J160-11 uses
a disposable Chromium profile and the bundled, local-only browser extension to
set 200% native zoom in the single 1280 px desktop cell. J160-12 uses a mouse at
both widths to cover the responsive audit hover controls. The rerun cases
retain screenshots, video and diagnostic JSON. Other cases also retain traces.

Redact the evidence using #74's sanitizer and stop both supervisors after the
runs. QA-160-03's keyboard quarantine was cleared in the historical
[rerun 2 record](../../sessions/160-rerun2.md). The production specimen 404 is
a negative control. The real screen-reader session and detail-pane slide
motion are outside these automated cases. See
[the integration session](../../sessions/74-190-160-integration-2026-12-03.md)
for historical and fresh evidence.
