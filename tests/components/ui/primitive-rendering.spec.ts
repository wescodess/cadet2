// @vitest-environment node
import { chromium } from '@playwright/test'
import type { Browser } from '@playwright/test'
import { Upload } from 'lucide-vue-next'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import type { VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'

import { Button } from '~/components/ui/button'
import { NativeSelect } from '~/components/ui/native-select'
import { Select, SelectTrigger, SelectValue } from '~/components/ui/select'

import { buildAppCss } from '../../unit/design/compiled-css'
import { recordJson } from '../../unit/design/css-source'

type Expression = 'client' | 'representative'
type Theme = 'light' | 'dark'

interface Measured {
  width: string
  height: string
  color: string
  opacity: number
  placeholder: boolean
}

const buttonIconSize = { outside: '16px', client: '18px', representative: '15px' }
const explicitSize = '20px'
const disabledOpacity = 0.5

const contexts: [string, Expression[]][] = [
  ['outside any expression', []],
  ['in the client expression', ['client']],
  ['in the representative expression', ['representative']],
  ['client inside representative', ['representative', 'client']],
  ['representative inside client', ['client', 'representative']],
]

const icons = {
  unsized: {},
  'size-class': { class: 'size-5' },
  'width-height-classes': { class: 'w-5 h-5' },
  'size-attribute': { size: 20 },
}

const fixtureUtilities = ['size-5', 'w-5', 'h-5']

const panels = (['client', 'representative'] as const).flatMap((expression) =>
  (['light', 'dark'] as const).map((theme) => [expression, theme] as const),
)

let browser: Browser
let measured: Record<string, Measured> = {}

function iconButton(context: string, expressions: Expression[]) {
  const button = h(Button, { variant: 'secondary', 'data-context': context }, () => [
    ...Object.entries(icons).map(([name, props]) =>
      h(Upload, { ...props, 'aria-hidden': 'true', 'data-icon': name }),
    ),
    'Upload',
  ])
  return expressions.reduceRight<VNode>(
    (inner, expression) => h('div', { 'data-expression': expression }, [inner]),
    button,
  )
}

function chevrons(expression: Expression, theme: Theme) {
  const option = () => h('option', 'Choice')
  const value = () => h(SelectValue, { placeholder: 'Choose' })
  return h(
    'div',
    {
      class: theme === 'dark' ? 'dark' : undefined,
      'data-expression': expression,
      'data-panel': `${expression}-${theme}`,
    },
    [
      h('div', { 'data-case': 'native' }, [h(NativeSelect, null, option)]),
      h('div', { 'data-case': 'native-disabled' }, [h(NativeSelect, { disabled: true }, option)]),
      h('div', { 'data-case': 'trigger-placeholder' }, [
        h(Select, null, () => h(SelectTrigger, null, value)),
      ]),
      h('div', { 'data-case': 'trigger-filled' }, [
        h(Select, { modelValue: 'first' }, () => h(SelectTrigger, null, value)),
      ]),
    ],
  )
}

function fixture() {
  return renderToString(
    createSSRApp({
      render: () =>
        h('main', [
          ...contexts.map(([context, expressions]) => iconButton(context, expressions)),
          ...panels.map(([expression, theme]) => chevrons(expression, theme)),
        ]),
    }),
  )
}

function rgb(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((start) =>
    Number.parseInt(hex.slice(start, start + 2), 16),
  )
  return `rgb(${String(red)}, ${String(green)}, ${String(blue)})`
}

function reading(key: string) {
  const value = measured[key]
  if (!value) throw new Error(`Nothing measured for ${key}`)
  return value
}

beforeAll(async () => {
  const markup = await fixture()
  const css = await buildAppCss(fixtureUtilities)
  browser = await chromium.launch()
  const page = await browser.newPage()
  await page.setContent(
    `<!doctype html><html><head><style>${css}</style></head><body>${markup}</body></html>`,
  )
  measured = await page.evaluate(() => {
    function measure(element: Element) {
      const style = getComputedStyle(element)
      let opacity = 1
      for (let node: Element | null = element; node; node = node.parentElement)
        opacity *= Number(getComputedStyle(node).opacity)
      const trigger = element.closest('[data-slot="select-trigger"]')
      return {
        width: style.width,
        height: style.height,
        color: style.color,
        opacity,
        placeholder: trigger?.hasAttribute('data-placeholder') ?? false,
      }
    }
    const readings: Record<string, ReturnType<typeof measure>> = {}
    for (const icon of document.querySelectorAll('[data-context] [data-icon]')) {
      const context = icon.closest('[data-context]')?.getAttribute('data-context') ?? ''
      readings[`${context}/${icon.getAttribute('data-icon') ?? ''}`] = measure(icon)
    }
    for (const chevron of document.querySelectorAll('[data-case] svg')) {
      const panel = chevron.closest('[data-panel]')?.getAttribute('data-panel') ?? ''
      const kind = chevron.closest('[data-case]')?.getAttribute('data-case') ?? ''
      readings[`${panel}/${kind}`] = measure(chevron)
    }
    return readings
  })
  await page.close()
}, 60_000)

afterAll(async () => {
  await browser.close()
})

describe('Button icons in Chromium with the compiled app stylesheet', () => {
  it.each(contexts)('draws an unsized icon %s at the nearest expression size', (context, path) => {
    const size = buttonIconSize[path.at(-1) ?? 'outside']
    expect(reading(`${context}/unsized`)).toMatchObject({ width: size, height: size })
  })

  it.each(contexts)('honours only a size-* class as an explicit size %s', (context, path) => {
    const size = buttonIconSize[path.at(-1) ?? 'outside']
    expect(reading(`${context}/size-class`)).toMatchObject({
      width: explicitSize,
      height: explicitSize,
    })
    for (const overridden of ['width-height-classes', 'size-attribute'])
      expect(reading(`${context}/${overridden}`)).toMatchObject({ width: size, height: size })
  })
})

describe('select chevrons in Chromium with the compiled app stylesheet', () => {
  const { theme: tokens } = recordJson()

  it.each(
    panels.flatMap(([expression, theme]) =>
      ['native', 'trigger-placeholder', 'trigger-filled'].map(
        (kind) => [kind, expression, theme] as const,
      ),
    ),
  )(
    'draws the %s chevron at full --muted-foreground in the %s %s panel',
    (kind, expression, theme) => {
      const chevron = reading(`${expression}-${theme}/${kind}`)
      expect(chevron.placeholder).toBe(kind === 'trigger-placeholder')
      expect(chevron.color).toBe(rgb(tokens[theme]['muted-foreground'] ?? ''))
      expect(chevron.opacity).toBe(1)
    },
  )

  it.each(panels)(
    'still dims the disabled native chevron by half in the %s %s panel',
    (expression, theme) => {
      expect(reading(`${expression}-${theme}/native-disabled`).opacity).toBe(disabledOpacity)
    },
  )
})
