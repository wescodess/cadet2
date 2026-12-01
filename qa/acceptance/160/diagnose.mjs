import { chromium } from '@playwright/test'
import fs from 'node:fs/promises'
const b = await chromium.launch()
const p = await b.newPage({ reducedMotion: 'reduce' })
await p.goto('http://127.0.0.1:3000/dev/relay')
await p.getByRole('heading', { level: 1 }).waitFor()
const statuses = await p
  .getByRole('status')
  .filter({ hasText: /Saving/ })
  .evaluateAll((els) =>
    els.map((el) => ({
      word: el.textContent,
      animations: Array.from(el.getElementsByTagName('svg')).map((svg) => ({
        name: getComputedStyle(svg).animationName,
        duration: getComputedStyle(svg).animationDuration,
        play: getComputedStyle(svg).animationPlayState,
        active: svg.getAnimations().map((a) => a.playState),
      })),
    })),
  )
const signed = await p
  .getByText('Signed', { exact: true })
  .evaluateAll((els) =>
    els.map((el) => ({ tag: el.tagName, html: el.parentElement.outerHTML.slice(0, 2500) })),
  )
await fs.writeFile(
  process.env.QA_EVIDENCE + '/diagnose.json',
  JSON.stringify({ statuses, signed }, null, 2),
)
await b.close()
