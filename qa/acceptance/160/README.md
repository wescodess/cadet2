# Ticket 160 acceptance

Independent oracles: ticket #160, parent #72, DESIGN.md and its dated amendments,
GLOSSARY.md, the approved Relay record, tokens.css/json, and the A11Y/PA-10/11
profiles in qa/plans/portals-pilot.md. The implementer's comparison is context.

Run through cadet2-run with `--lease qa-160`. `stack.py` starts an anonymous local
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

`quarantine.json` excludes J160-05 from acceptance credit after inconsistent
focus results on the pinned candidate. The runner still executes the check; a
raw pass does not clear the quarantine. See failure record QA-160-03.
