export const oracle = {
  tokens:
    '#160 AC1: Tokens match docs/design/system/tokens.css and tokens.json exactly in both themes; computed contrast for every text and state pair meets WCAG 2.2 AA (recorded).',
  fonts: '#160 AC2: Fonts are self-hosted (no runtime Google Fonts requests).',
  states:
    '#160 AC3: Each shared primitive has a component test for its states (including colour-independent glyph and word for every state) and an accessibility check; the turn bar and holder render the four turn states.',
  specimen:
    '#160 AC4: A specimen route available only in development (never in deployed builds) renders every primitive in both themes and both expressions.',
  motion:
    'DESIGN.md section 9: Under prefers-reduced-motion: reduce, slides become fades and fades become instant; spinners stop and the words carry the state.',
  a11y: 'qa/plans/portals-pilot.md A11Y: Semantic headings/labels/landmarks, meaningful links, text for every status/actor, visible focus, keyboard operation, screen-reader announcements for committed status, linked error summary plus field errors.',
}
