import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computeAccessibleDescription, computeAccessibleName, getRole } from 'dom-accessibility-api'
import { defineComponent, h } from 'vue'

import FieldError from '~/components/ui/field/FieldError.vue'
import ClientSpecimen from '~/specimen/ClientSpecimen.vue'
import RepresentativeSpecimen from '~/specimen/RepresentativeSpecimen.vue'

enableAutoUnmount(afterEach)

const liveRegionRoles = new Set(['alert', 'status', 'log', 'marquee', 'timer'])

function describedBy(control: Element) {
  return (control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
}

function referencedElements(control: Element) {
  return describedBy(control).map((id) => {
    const matches = control.ownerDocument.querySelectorAll(`[id="${id}"]`)
    expect(matches, `#${id} resolves to exactly one element`).toHaveLength(1)
    return matches[0] as Element
  })
}

function expectAnnouncedOnFocus(control: Element, name: string, texts: string[]) {
  expect(computeAccessibleName(control)).toBe(name)
  expect(control.getAttribute('aria-invalid')).toBe('true')
  const description = computeAccessibleDescription(control)
  for (const text of texts) expect(description).toContain(text)
  for (const element of referencedElements(control)) {
    expect(
      liveRegionRoles.has(getRole(element) ?? ''),
      `#${element.id} is referenced by aria-describedby; WebKit drops a live region's text from the description`,
    ).toBe(false)
  }
}

function controlLabelled(name: string) {
  const label = [...document.querySelectorAll('label')].find((l) => l.textContent.trim() === name)
  if (!label?.control) throw new Error(`No control labelled ${name}`)
  return label.control
}

describe('FieldError', () => {
  it('lets a control describe itself by the error while the error stays an alert', () => {
    const form = defineComponent({
      setup: () => () =>
        h('div', [
          h(FieldError, { id: 'code-error' }, () => [
            h('span', { class: 'sr-only' }, 'Error: '),
            'Enter the code from the letter',
          ]),
          h('label', { for: 'code' }, 'Code'),
          h('input', { id: 'code', 'aria-invalid': 'true', 'aria-describedby': 'code-error' }),
        ]),
    })
    mount(form, { attachTo: document.body })

    const control = controlLabelled('Code')
    expectAnnouncedOnFocus(control, 'Code', ['Error:', 'Enter the code from the letter'])
    const [error] = referencedElements(control)
    expect(error?.closest('[role="alert"]')).not.toBeNull()
  })

  it('gives the errors prop text the same association', () => {
    const form = defineComponent({
      setup: () => () =>
        h('div', [
          h(FieldError, { id: 'name-error', errors: ['Enter your name'] }),
          h('label', { for: 'name' }, 'Name'),
          h('input', { id: 'name', 'aria-invalid': 'true', 'aria-describedby': 'name-error' }),
        ]),
    })
    mount(form, { attachTo: document.body })

    expectAnnouncedOnFocus(controlLabelled('Name'), 'Name', ['Enter your name'])
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Enter your name')
  })
})

describe.each(['light', 'dark'] as const)('the %s client specimen expiry date', (theme) => {
  it.each(['Day', 'Month', 'Year'])('describes %s by its example and its correction', (part) => {
    mount(ClientSpecimen, { attachTo: document.body, props: { theme } })

    expectAnnouncedOnFocus(controlLabelled(part), part, [
      'For example, 14 3 2027',
      'Error:',
      'Enter the expiry date as day, month and year',
    ])
  })
})

describe.each(['light', 'dark'] as const)('the %s representative specimen licence', (theme) => {
  it('describes Licence number by its hint and its correction', () => {
    mount(RepresentativeSpecimen, { attachTo: document.body, props: { theme } })

    expectAnnouncedOnFocus(controlLabelled('Licence number'), 'Licence number', [
      'As shown on the CICC register.',
      'Error:',
      'Enter the licence number as R followed by 6 digits',
    ])
  })
})
