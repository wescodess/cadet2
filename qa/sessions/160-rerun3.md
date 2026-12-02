# Acceptance gap rerun 3: ticket 160

Verdict: **ACCEPTED-PENDING-SCREEN-READER**. The requested audit contrast, native zoom, reflow and carry-forward smoke checks pass on the pinned candidate. The required real screen-reader session remains pending owner macOS permissions; this conditional acceptance is not UI merge permission or release sign-off.

- Candidate: https://github.com/wescodess/cadet2/pull/171, head 4daebfb1cb2594681f4fd9b22362cb8f12871c72.
- Base: dev eebd72992465dcd507e956399476f374a324fb82.
- Branch: qa/160-design-foundation, continued from 9599151502852c6482a046c0cf7cfbd262216405.
- Branch SHA: Recorded in the external accept-160d.md after commit.
- Date: 2026-12-02 UTC. Local macOS, synthetic local Convex/PGlite, Chromium. Desktop 1440×900; mobile 390×844. Light preference. Zero test retries.
- All three supplied earlier reports were read in full. Their earlier AC1–AC4 results and ten-pass keyboard clearance remain historical evidence; this scoped rerun adds the requested new-head smoke and outstanding checks.

## Per-gap status

| Gap | Status | Result |
| --- | --- | --- |
| QA-160-01 audit hover contrast | CLOSED | Final production audit: candidate 2/2 pass; base 2/2 deliberate contrast failures. All six filter pills, Reset, both responsive pagination copies and search placeholder measured. |
| QA-160-02 part 1: native zoom/reflow | CLOSED | Actual Chromium browser zoom factor 2 from 1280 px; both desktop and mobile 320 CSS px reflow pass. Metrics persisted before context cleanup. |
| QA-160-02 part 2: real screen reader | PENDING | Deliberately not attempted. Owner macOS permissions and a separate retained listening session are required. |
| QA-160-03 keyboard quarantine | Previously CLEARED | Prior 5+5 consecutive passes retained as instructed. Not repeated here; zoom/reflow each independently prove usable input and visible keyboard focus. |

## Independent oracles and method

#160 AC1: “computed contrast for every text and state pair meets WCAG 2.2 AA”; dispatch requires 4.5:1 for the named audit text. AC3 requires colour-independent glyphs and state words; AC4 requires both expressions/themes and a development-only specimen. DESIGN.md:389–395 requires 320 px reflow, actual 200% zoom, visible focus and a real screen-reader session. The A11Y profile requires keyboard operation and visible focus.

The QA skill, REAL-USER.md and TEMPLATES.md were followed. No implementer diff or implementation tests were read. Source/configuration was used only for build/runtime setup; approved records and prior independent QA oracles supply expectations. Repository changes are confined to qa/. UI actions use accessible roles/names; scripts read computed styles and layout for diagnostics. Reviewed grants use actual issuer/subject bindings and past operator review, carried forward from the reviewed #74 pattern. Account creation is through the visible signup flow; synthetic history uses isolated operator import/backfill and SQL bootstrap seams. No external provider operations or real-user data were used.

## Journey table

| Journey | Base result | Candidate result | Evidence below evidence root |
| --- | --- | --- | --- |
| J160-01 composed states | Original dev specimen-404 red retained; current base dev not rerun | 2/2 pass on new head, both themes and expressions | candidate-dev/composed-smoke/results.json |
| J160-02 production exclusion | 2/2 pass, negative control | 2/2 pass; build also reports specimen absent | base-production-final/production-exclusion/ and candidate-production-final/production-exclusion/ |
| J160-12 admitted audit hover | 0/2 pass: placeholder 3.80679:1, below 4.5 | 2/2 pass: placeholder 7.02980:1; all required controls above 4.5 | base-production-final/audit/ and candidate-production-final/audit/ |
| J160-10 320 CSS px reflow | Original absence red retained; no current base specimen journey | Desktop and mobile pass: inner/client/scroll widths 320; zero overflowing text; usable Unicode input, visible focus | candidate-dev/zoom-reflow/ |
| J160-11 actual 200% browser zoom | Original absence red retained | Desktop pass: zoom 2, CSS width 1280→640, DPR 1→2, text retained, scroll/client width 640, zero overflowing text; focus visible | candidate-dev/zoom-reflow/desktop-native-browser-zoom.json and desktop-zoom-200*.json |
| Real screen reader | Outside scope | PENDING, intentionally unrun | Separate session required |

Zoom/reflow native totals are three expected, zero unexpected/flaky, one intentional mobile duplicate zoom skip. Reflow itself ran in both browser modes; only the audit describe uses a mouse at both widths to exercise hover. The zoom fixture uses chrome.tabs.setZoom, not a CSS transform or pinch emulation. It compares the complete main text before/after and exercises input and focus. Focus diagnostics in all three cells report a visible 2 px outline. Browser observers reported no unexpected console/page/network errors in final candidate cells.

Final audit ratios, equal at both viewport widths:

| Text | Base | Candidate | Threshold |
| --- | --- | --- | --- |
| All six filter pills, hovered | 17.67867 | 17.67867 | 4.5 |
| Reset, hovered | 16.33416 | 16.33416 | 4.5 |
| Load more events, hovered | 16.20756 | 16.20756 | 4.5 |
| Search placeholder | 3.80679 | 7.02980 | 4.5 |

Both pagination buttons are responsive copies, not simultaneous visible controls. The retained pagination-layout JSON shows first-copy geometry on desktop and second-copy geometry on mobile; the other copy has zero geometry through a display:none ancestor. Each is measured in its visible viewport. Both exist in the DOM at both widths. No hidden-element interaction supplies proof.

## Recovery and discarded attempts

The first production build passed, but runtime setup collided with pre-existing services on ports 3000/3210 and received BadAdminKey. Those unrelated processes were left untouched; subsequent runs use isolated ports 3100/3310/3311 and matching local issuer/site URLs. The failed attempt is setup evidence only.

The initial audit journey incorrectly required two visible pagination buttons per viewport. Candidate ratios passed but its count assertion failed; base additionally failed placeholder contrast. Diagnostic geometry established responsive copies. After correcting the coverage assertion, both candidate cells passed and both base cells failed solely for the independently required placeholder threshold. Initial runs are retained under candidate-production/ and base-production/; only the *-production-final runs supply the accepted comparison. This is an explained journey correction, not a flaky-test retry.

Both production artifacts were freshly built at their pins with frozen installs. Final production reruns reuse those same built artifacts with fresh synthetic account/database directories. Dev uses the prior polling layer with 10-second polling and ignored generated/data paths. Heavy steps check load1 and hold above 15. Runtime runs use lease qa-160d. Evidence-processing lease refusals are retried once per minute up to 120 minutes; no other owner's lock is changed.

Tracing is disabled for audit and zoom/reflow to avoid the prior archive lifecycle failures. Every executed audit/zoom/reflow cell has screenshots/video; measurement JSON is written directly to disk before teardown. Composed/exclusion retain traces, video and screenshots. The intentionally skipped zoom duplicate has no claimed media. Native results and child status, rather than stack-wrapper exit 0, determine pass/fail; base stack lifecycle exit 0 coexists with child audit exit 1 and two native failures.

## Bugs and remaining failure records

### S3: Search placeholder is below AA on base; verified corrected on candidate

- Build: base eebd72992465dcd507e956399476f374a324fb82 versus candidate 4daebfb1cb2594681f4fd9b22362cb8f12871c72; local production Chromium, both widths, light.
- Found by: J160-12, accept 160 rerun 3. Status: resolved by candidate; no new GitHub bug filed.

#### Steps
1. Create a synthetic account, install reviewed admin authority and seed audit history.
2. Sign in through the UI and open Audit trail.
3. Inspect the Search placeholder contrast against its painted background.

#### Expected
At least 4.5:1, #160 AC1 and dispatch.

#### Actual
Base 3.80679:1; candidate 7.02980:1 at both widths. Remaining requested hover controls exceed 4.5:1 in both artifacts.

#### Evidence
base-production-final/audit/{desktop,mobile}-hover-contrast.json, results.json and artifacts/; corresponding candidate-production-final paths. Media and screenshots retained; audit tracing deliberately disabled.

### S2: Required real screen-reader evidence remains pending

- Build: candidate pin above; real listening session unrun.
- Found by: approved proof-timing requirement. Classification: evidence blocker, no observed screen-reader product defect.

#### Steps
1. After owner macOS permissions, open the pinned specimen with a real screen reader.
2. Retain the required listening/interaction session and evaluate announcements and operation.

#### Expected
DESIGN.md:395 requires at least one real screen-reader session before UI merge.

#### Actual
Not attempted as instructed. Roles, axe, keyboard and browser zoom cannot replace this record. Conditional acceptance leaves this gate open.

#### Evidence
No real screen-reader artifact is claimed. Original QA-160-02 record and this dispatch retain the pending requirement.

## Evidence, checks and cleanup

Evidence root: /Users/wesleyukadike/.orchestrate/evidence/cadet2/160/rerun3/.
Runtime receipts/logs and this report: /Users/wesleyukadike/.orchestrate/scratch/cadet2-qa-171-accept-160d/.

Final proof directories are candidate-production-final/, base-production-final/ and candidate-dev/. Direct metrics include *-hover-contrast.json, *-pagination-layout.json, desktop-native-browser-zoom.json, *-reflow-320*.json and desktop-zoom-200*.json. Native reporter JSON and artifacts retain the actual results/media. Earlier attempts remain separated and are not counted green.

Scoped formatting, Python syntax, git whitespace validation and archive integrity passed. Evidence sanitization and final cleanup verification: passed: 11 valid sanitized archives, 41 text files updated, no JWT residue found, 36 nonempty PNGs and 25 videos across retained runs; cleanup-verification.json confirms no listener on any owned runtime port. The temporary preview tab is closed. No full pnpm verify, static conformance suite, managed staging, external provider behavior, Firefox/WebKit, physical device, real screen reader, owner visual decision or release sign-off is claimed. No PR opened and no GitHub bugs filed.

## Pins and hosted state

Live PR head and dev matched the supplied pins at start and end (inspect.log and end-refs.log). Hosted status is separate from these local QA results: Verify pending; Secrets (all branches) skipped; no submitted reviews; zero unresolved review threads. QA branch push: qa/160-design-foundation; exact pushed SHA recorded above.

PR https://github.com/wescodess/cadet2/pull/171, head 4daebfb1cb2594681f4fd9b22362cb8f12871c72, checks and reviews Verify pending; Secrets (all branches) skipped; no submitted reviews; zero unresolved review threads.
