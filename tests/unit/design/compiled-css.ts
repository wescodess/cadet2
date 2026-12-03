import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

import { compile } from 'tailwindcss'

import { repoPath } from './css-source'

interface SourceEntry {
  base: string
  pattern: string
  negated: boolean
}

interface Scanner {
  scan(): string[]
  scanFiles(input: { content: string; extension: string }[]): string[]
}

type Oxide = { Scanner: new (options: { sources: SourceEntry[] }) => Scanner }

const entry = repoPath('app/assets/css/tailwind.css')
const viteRoot = repoPath('app')

function packageStylesheet(id: string) {
  const root = repoPath(`node_modules/${id}`)
  const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
    style?: string
    exports?: { '.'?: { style?: string } }
  }
  return resolve(root, manifest.exports?.['.']?.style ?? manifest.style ?? 'index.css')
}

function appCompiler() {
  return compile(readFileSync(entry, 'utf8'), {
    base: dirname(entry),
    loadStylesheet: (id: string, base: string) => {
      const path = id.startsWith('.') ? resolve(base, id) : packageStylesheet(id)
      return Promise.resolve({ path, base: dirname(path), content: readFileSync(path, 'utf8') })
    },
  })
}

export async function compileAppCss(candidates: string[]) {
  return (await appCompiler()).build(candidates)
}

export async function buildAppCss(markup: string[] = []) {
  const compiler = await appCompiler()
  const vite = createRequire(import.meta.url).resolve('@tailwindcss/vite')
  const { Scanner } = createRequire(vite)('@tailwindcss/oxide') as Oxide
  const root: SourceEntry[] =
    compiler.root === 'none'
      ? []
      : compiler.root === null
        ? [{ base: viteRoot, pattern: '**/*', negated: false }]
        : [{ ...compiler.root, negated: false }]
  const scanner = new Scanner({ sources: [...root, ...compiler.sources] })
  const candidates = [
    ...scanner.scan(),
    ...scanner.scanFiles(markup.map((content) => ({ content, extension: 'html' }))),
  ]
  return compiler.build(candidates)
}
