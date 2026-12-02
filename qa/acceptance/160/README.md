# Ticket 160 acceptance

Independent oracles: ticket #160, parent #72, DESIGN.md and its dated amendments,
GLOSSARY.md, the approved Relay record, tokens.css/json, and the A11Y/PA-10/11
profiles in qa/plans/portals-pilot.md. The implementer's comparison is context.

Run through cadet2-run with `--lease qa-160c`. `stack.py` starts an anonymous local
Convex backend and a synthetic auth store, then the pinned checkout in dev or
production. It accepts one command through its scratch command.json file and
writes result.json plus command.log. Write its scratch stop file to stop it.
Never reuse account/state directories across base and candidate runs.

Example command inside the leased stack:

```
QA_URL=http://127.0.0.1:3000 QA_MODE=dev QA_EVIDENCE=/absolute/evidence/run \
QA_DESIGN_RECORD_ROOT=/absolute/candidate-checkout \
QA_AXE=/absolute/scratch/axe-core/axe.min.js \
pnpm exec playwright test -c qa/acceptance/160/playwright.config.ts
```

The runner uses desktop 1440×900 and mobile 390×844 Chromium, one worker, no
retries, and retains every video, trace and screenshot outside git. Computed
style reads and axe are diagnostics; UI actions use accessible roles and names.
The production route boundary may pass on base: base has no specimen. That
negative control cannot establish red-on-base proof for introduction of the
specimen. Development specimen journeys should fail on base's 404.

Open owner questions Q1, Q2 and Q4–Q7 are excluded as instructed. Detail-pane
slide motion requires a surface outside this foundation and is recorded separately
from the saving-spinner and hover-fade checks.

Base dev startup can require the QA-only `base-runtime` layer, selected through
`QA_BASE_RUNTIME_LAYER`. It asks Nitro to bundle generated Convex modules so
its emitted dev server does not resolve them from the filesystem root. This
changes build resolution only and must be disclosed with baseline results.

`QA_DESIGN_RECORD_ROOT` selects the pinned approved design records only. The
current candidate record adds two shadow variables to each theme. The real
screen-reader and actual browser zoom proof required by the 2026-11-22 DESIGN.md
amendment remains a separate gate from role and axe checks.

The original J160-05 inconsistency remains recorded in quarantine.json. Rerun 2 cleared the quarantine after ten consecutive passes on the pinned candidate.

For the focused gap rerun, hold `qa-160b` and invoke `rerun.py` inside the
stack with checkout, runtime directory, evidence directory and `candidate`
or `base`. The candidate phase warms the route and runs J160-05 five times
per viewport, then checks native Chromium zoom, 320 px reflow and audit hover
contrast. The base phase runs audit hover only; its absent specimen is already
recorded in the original report. `seed-audit` in the runtime directory enables
the isolated SQL history fixture before startup; the source history uses the
same operator import/backfill seams as ticket 74. Reviewed grants bind the
actual JWT subject and issuer and retain past review time and operator evidence.

The native zoom fixture uses `chrome.tabs.setZoom(2)` and records the returned
factor, CSS viewport and device-pixel ratio. Both audit viewport widths use a
mouse pointer so hover styles apply. The screen-reader session remains separate
and is not performed by this driver. Each completed phase stops its local stack.

Rerun 2 uses the QA-only polling-runtime layer for development and production-rerun.py for separately built production audit checks. J160-05 passed five consecutive repetitions per viewport with zero retries; quarantine.json records its clearance and retained original failure. Native zoom and screen-reader proof are separate gates.

Rerun 3 uses lease `qa-160d`, app port 3100 and Convex ports 3310/3311
because the default ports were occupied. It runs J160-01 as the carry-forward
smoke and J160-02 on both production artifacts. The audit pagination controls
are responsive copies: desktop exposes the first and mobile exposes the second;
measure each while visible. Diagnostic geometry records both copies per width.
Audit and zoom/reflow disable runner tracing to avoid the prior archive lifecycle
failure; screenshots and videos remain enabled. Contrast, geometry, browser zoom
and focus metrics are written directly to the evidence directory before cleanup.
The real screen-reader session remains pending and is not run by this suite.
