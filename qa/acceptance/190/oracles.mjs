export const oracle = {
  cache:
    '#190 final scope: "Every error response is `private, no-store`, including errors returned by route handlers."',
  api: '#190 final correction: "`/api/**` errors never render the HTML error document or embed session data. Errors the server raises come back as JSON."',
  auth: '#190 final correction: "Better Auth\'s unknown-route 404 stays empty, now with `private, no-store`."',
  page: '#190 final scope: "Page error documents may hydrate the caller\'s own session, as every signed-in page does, because the header needs it. They are `private, no-store`."',
  raw: 'Containment contract, Private errors: "Every non-canonical target, such as `/./api/**`, `/x/../api/**`, `/\\api/**` or their percent-encoded forms, fails closed to the JSON error."',
  history:
    'legacy-surface-removal.md:28: "Private pages/APIs are no-store and not prerendered; stale SSR payloads, history state or caches cannot act as authority."',
  admin:
    '#159 containment contract: "admitted errors, including 404 page documents and API responses, retain Cache-Control: private, no-store"',
}
