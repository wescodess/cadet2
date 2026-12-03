// @vitest-environment node
import { spawnSync } from 'node:child_process'
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  cpSync,
  readdirSync,
  chmodSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { authorityFixture } from '../support/quality-authority-fixture.mjs'

vi.setConfig({ testTimeout: 30000 })

const root = resolve('.')
const directories = []
function fixture(files) {
  const canonical = Object.keys(files).some((file) => file.startsWith('convex/'))
    ? authorityFixture({})
    : null
  const directory = canonical?.directory ?? mkdtempSync(join(tmpdir(), 'structural-'))
  directories.push(directory)
  const put = (file, content) => {
    mkdirSync(dirname(join(directory, file)), { recursive: true })
    writeFileSync(join(directory, file), content)
  }
  put('.gitignore', 'node_modules/\n.quality-output/\n')
  put(
    'package.json',
    JSON.stringify({
      name: 'fixture',
      type: 'module',
      private: true,
      ...(canonical ? { dependencies: { convex: '^1.32.0' } } : {}),
    }),
  )
  put(
    'scripts/quality/baselines/boundaries.json',
    JSON.stringify({
      date: '2026-11-21',
      commit: '1b335bface0686641850ea8cd23aa5c5dea4e45c',
      counts: {},
    }),
  )
  put(
    'scripts/quality/baselines/dead-code.json',
    JSON.stringify({
      date: '2026-11-21',
      commit: '1b335bface0686641850ea8cd23aa5c5dea4e45c',
      counts: {},
    }),
  )
  put(
    'scripts/quality/baselines/duplication.json',
    JSON.stringify({
      date: '2026-11-21',
      commit: '1b335bface0686641850ea8cd23aa5c5dea4e45c',
      counts: {},
    }),
  )
  if (
    canonical &&
    Object.hasOwn(files, 'convex/_generated/server.ts') &&
    !Object.hasOwn(files, 'convex/_generated/server.js')
  )
    rmSync(join(directory, 'convex/_generated/server.js'))
  for (const [file, content] of Object.entries(files)) put(file, content)
  if (!canonical) symlinkSync(join(root, 'node_modules'), join(directory, 'node_modules'), 'dir')
  for (const args of [
    ['init', '-q'],
    ['add', '.'],
    [
      '-c',
      'user.name=Fixture',
      '-c',
      'user.email=fixture@example.invalid',
      'commit',
      '-qm',
      'fixture',
    ],
  ]) {
    const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8' })
    expect(result.status, result.stderr).toBe(0)
  }
  const objects = spawnSync('git', ['rev-parse', '--git-path', 'objects'], {
    cwd: root,
    encoding: 'utf8',
  })
  expect(objects.status, objects.stderr).toBe(0)
  put('.git/objects/info/alternates', `${resolve(root, objects.stdout.trim())}\n`)
  return { directory, put }
}
function row(name, directory, extra = {}, args = []) {
  mkdirSync(join(directory, '.quality-output'), { recursive: true })
  const evidence = mkdtempSync(join(directory, '.quality-output/run-'))
  const result = spawnSync(process.execPath, [join(root, `scripts/quality/${name}.mjs`), ...args], {
    cwd: directory,
    encoding: 'utf8',
    env: { ...process.env, QUALITY_BASE_REF: 'HEAD', QUALITY_OUTPUT_DIR: evidence, ...extra },
    maxBuffer: 16 * 1024 * 1024,
  })
  return { status: result.status, output: result.stdout + result.stderr }
}
function track(directory, ...files) {
  const result = spawnSync('git', ['add', ...files], { cwd: directory, encoding: 'utf8' })
  expect(result.status, result.stderr).toBe(0)
}
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

it('rejects a cycle at the boundaries command and admits an acyclic control', () => {
  const { directory, put } = fixture({
    'shared/a.ts': "import { b } from './b'; export const a = () => b()",
    'shared/b.ts': "import { a } from './a'; export const b = () => a()",
  })
  const denied = row('boundaries', directory)
  expect(denied.status).toBe(1)
  expect(denied.output).toMatch(/boundaries regression.*|boundaries: new files must be clean/s)
  put('shared/b.ts', 'export const b = () => 1')
  const admitted = row('boundaries', directory)
  expect(admitted.output).toContain('boundaries: PASS')
  expect(admitted.status).toBe(0)
})

it('rejects private imports, including an index in a private directory, and admits its owner', () => {
  const { directory, put } = fixture({
    'shared/consumer.ts': "import { secret } from './feature/private/index'; console.log(secret)",
    'shared/feature/private/index.ts': 'export const secret = 1',
  })
  const denied = row('boundaries', directory)
  expect(denied.output).toMatch(/boundaries regression|boundaries: new files must be clean/)
  expect(denied.status).toBe(1)
  put('shared/consumer.ts', '')
  put('shared/feature/index.ts', "import { secret } from './private/index'; console.log(secret)")
  expect(row('boundaries', directory).status).toBe(0)
})

it.each([
  ['native', 1, 2, /boundaries regression/],
  ['omit-new', 1, 1, /Invalid dependency-cruiser report/],
  ['omit-all', 1, 0, /Invalid dependency-cruiser report/],
  ['positive', 0, 0, /boundaries: PASS/],
])(
  'checks %s boundary reports with inherited debt at the public row',
  (mode, status, count, message) => {
    const { directory, put } = fixture({
      'app/lib/utils.ts':
        mode === 'positive'
          ? 'console.log(1)'
          : "import { secret } from '../../shared/private/secret'; import { server } from '../../server/control'; console.log(secret, server)",
      'shared/private/secret.ts': 'export const secret = 1',
      'server/control.ts': 'export const server = 2',
    })
    rmSync(join(directory, 'node_modules'))
    mkdirSync(join(directory, 'node_modules/.bin'), { recursive: true })
    for (const name of readdirSync(join(root, 'node_modules')).filter((name) => name !== '.bin'))
      symlinkSync(join(root, 'node_modules', name), join(directory, 'node_modules', name))
    cpSync(join(root, 'scripts/quality'), join(directory, 'scripts/quality'), { recursive: true })
    put(
      'scripts/quality/baselines/boundaries.json',
      JSON.stringify({
        date: '2026-11-21',
        commit: '1b335bface0686641850ea8cd23aa5c5dea4e45c',
        counts:
          mode === 'positive'
            ? {}
            : { 'app/lib/utils.ts|entry:shared/|shared/private/secret.ts': 1 },
      }),
    )
    put(
      'node_modules/.bin/depcruise',
      `#!/usr/bin/env node
const { spawnSync } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const result = spawnSync(${JSON.stringify(join(root, 'node_modules/.bin/depcruise'))}, process.argv.slice(2), { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
if (result.status !== 0) { process.stderr.write(result.stderr); process.exit(result.status ?? 1); }
const report = JSON.parse(result.stdout);
writeFileSync('.quality-output/native.json', JSON.stringify(report));
if (process.env.BOUNDARY_REPORT_MODE === 'omit-new') report.summary.violations = report.summary.violations.filter(v => v.rule.name !== 'client-entry');
if (process.env.BOUNDARY_REPORT_MODE === 'omit-all') report.summary.violations = [];
report.summary.error = report.summary.violations.length;
report.summary.advisedExitCode = report.summary.error;
writeFileSync('.quality-output/emitted.json', JSON.stringify(report));
process.stdout.write(JSON.stringify(report));
`,
    )
    chmodSync(join(directory, 'node_modules/.bin/depcruise'), 0o755)
    mkdirSync(join(directory, '.quality-output'), { recursive: true })
    const environment = { ...process.env, QUALITY_BASE_REF: 'HEAD', BOUNDARY_REPORT_MODE: mode }
    delete environment.QUALITY_OUTPUT_DIR
    const result = spawnSync(
      process.execPath,
      [join(directory, 'scripts/quality/boundaries.mjs')],
      {
        cwd: directory,
        encoding: 'utf8',
        env: environment,
        maxBuffer: 16 * 1024 * 1024,
      },
    )
    expect(result.status, result.stdout + result.stderr).toBe(status)
    expect(result.stdout + result.stderr).toMatch(message)
    const native = JSON.parse(readFileSync(join(directory, '.quality-output/native.json'), 'utf8'))
    const emitted = JSON.parse(
      readFileSync(join(directory, '.quality-output/emitted.json'), 'utf8'),
    )
    expect(native.summary.violations).toHaveLength(mode === 'positive' ? 0 : 2)
    expect(emitted.summary.violations).toHaveLength(count)
    expect(emitted.modules).toStrictEqual(native.modules)
  },
)

it('rejects an unused file and admits a reachable file at the dead-code command', () => {
  const { directory, put } = fixture({
    'shared/unused.ts': 'export const value = 1',
    'index.ts': 'console.log(1)',
  })
  const denied = row('dead-code', directory)
  expect(denied.output).toMatch(/dead-code regression|dead-code: new files must be clean/)
  expect(denied.status).toBe(1)
  put('index.ts', "import { value } from './shared/unused'; console.log(value)")
  expect(row('dead-code', directory).status).toBe(0)
})

it('keeps tracked source in Knip when gitignored and excludes ignored untracked source', () => {
  const { directory, put } = fixture({
    'shared/ignored/value.ts': 'export const value = 1',
    'index.ts': 'console.log(1)',
  })
  expect(row('dead-code', directory).status).toBe(1)
  put('.gitignore', 'node_modules/\n.quality-output/\nshared/ignored/\n')
  const denied = row('dead-code', directory)
  expect(denied.output).toContain('shared/ignored/value.ts')
  expect(denied.status).toBe(1)
  put('index.ts', "import { value } from './shared/ignored/value'; console.log(value)")
  put('shared/ignored/untracked.ts', 'export const untracked = 2')
  expect(row('dead-code', directory).status).toBe(0)
  put('shared/literal[route].ts', 'export const unused = 3')
  const literal = row('dead-code', directory)
  expect(literal.output).toContain('shared/literal[route].ts')
  expect(literal.status).toBe(1)
})

it('rejects an ignored untracked framework entry as a consumer of tracked source', () => {
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"nuxt":"4.3.1"}}',
    'index.ts': "import { defineNuxtConfig } from 'nuxt/config'; console.log(defineNuxtConfig({}))",
    'shared/helper.ts': 'export const value = 7',
  })
  put('.gitignore', 'node_modules/\n.quality-output/\nserver/api/phantom.get.ts\n')
  put(
    'server/api/phantom.get.ts',
    "import { value } from '../../shared/helper'; export default () => value",
  )
  const denied = row('dead-code', directory)
  expect(denied.output).toMatch(/outside.*source inventory/)
  expect(denied.status).toBe(1)
  rmSync(join(directory, 'server/api/phantom.get.ts'))
  put(
    'index.ts',
    "import { defineNuxtConfig } from 'nuxt/config'; import { value } from './shared/helper'; console.log(defineNuxtConfig({}), value)",
  )
  expect(row('dead-code', directory).status).toBe(0)
})

it('rejects an unused export and admits the same exported value when consumed', () => {
  const { directory, put } = fixture({
    'index.ts': "import { used } from './shared/value'; console.log(used)",
    'shared/value.ts': 'export const used = 1; export const unused = 2',
  })
  const denied = row('dead-code', directory)
  expect(denied.output).toMatch(/dead-code.*(?:exports|new files must be clean)/s)
  expect(denied.status).toBe(1)
  put('index.ts', "import { used, unused } from './shared/value'; console.log(used, unused)")
  expect(row('dead-code', directory).status).toBe(0)
})

for (const tag of ['public', 'beta', 'alias']) {
  it(
    'rejects Knip suppression @' + tag + ' and admits source strings and a consumed export',
    () => {
      const { directory, put } = fixture({
        'index.ts': "import { used } from './shared/value'; console.log(used)",
        'shared/value.ts': `export const used = 1\n/** @${tag} */\nexport const unused = 2`,
      })
      const denied = row('dead-code', directory)
      expect(denied.output).toContain('Knip suppression')
      expect(denied.status).toBe(1)
      put('shared/value.ts', `export const used = '/** @${tag} */'\nexport const unused = 2`)
      put('index.ts', "import { used, unused } from './shared/value'; console.log(used, unused)")
      expect(row('dead-code', directory).status).toBe(0)
      put('shared/value.ts', `export const used = 1\n// @${tag}\nexport const unused = 2`)
      expect(row('dead-code', directory).output).toContain('Knip suppression')
    },
  )
}

for (const location of ['shared', 'convex', 'convex/helpers']) {
  it('reports ordinary unused helpers under ' + location + ' and admits an actual consumer', () => {
    const file = `${location}/helper.ts`
    const { directory, put } = fixture({
      'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
      'index.ts': "import { v } from 'convex/values'; console.log(v.string())",
      [file]: 'export const value = 7',
    })
    const denied = row('dead-code', directory)
    expect(denied.output).toContain(`${file}|files|${file}`)
    expect(denied.status).toBe(1)
    put('index.ts', `import { value } from './${file}'; console.log(value)`)
    put(file, "import { v } from 'convex/values'; export const value = v.string()")
    expect(row('dead-code', directory).status).toBe(0)
  })
}

it('admits registered Convex exports and framework defaults but checks their unrelated exports', () => {
  const registrations = [
    'query',
    'mutation',
    'action',
    'internalQuery',
    'internalMutation',
    'internalAction',
    'httpAction',
  ]
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
    'index.ts': 'console.log(1)',
    'convex/_generated/server.ts': `export { ${registrations.map((r) => `${r}Generic as ${r}`).join(', ')} } from 'convex/server'`,
    'convex/functions.ts': `import { ${registrations.join(', ')} } from './_generated/server'\n${registrations.map((r, i) => `export const entry${i} = ${r}(${r === 'httpAction' ? 'async () => new Response("control")' : '{ args: {}, handler: () => null }'})`).join('\n')}\nexport const unused = 1`,
    'convex/schema.ts':
      "import { defineSchema } from 'convex/server'; export default defineSchema({})",
    'convex/auth.config.ts': 'export default { providers: [] }',
    'convex/convex.config.ts':
      "import { defineApp } from 'convex/server'; export default defineApp()",
    'convex/http.ts':
      "import { httpRouter } from 'convex/server'; const http = httpRouter(); export default http",
    'convex/crons.ts':
      "import { cronJobs } from 'convex/server'; const crons = cronJobs(); export default crons",
  })
  const denied = row('dead-code', directory)
  expect(denied.output).toContain('convex/functions.ts|exports|unused')
  expect(denied.status).toBe(1)
  put('index.ts', "import { unused } from './convex/functions'; console.log(unused)")
  const admitted = row('dead-code', directory)
  expect(admitted.output).toContain('dead-code: PASS')
  expect(admitted.status).toBe(0)
  put('convex/auth.config.ts', 'export default { providers: [] }; export const unrelated = 1')
  expect(row('dead-code', directory).output).toContain('convex/auth.config.ts|exports|unrelated')
}, 60000)

it('rejects identical unused defaults outside the actual Convex component root', () => {
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
    'index.ts': "import { v } from 'convex/values'; console.log(v.string())",
  })
  for (const [name, source] of [
    ['helper.ts', 'export default { unused: 197 }'],
    ['auth.config.ts', 'export default { unused: 197 }'],
    ['schema.ts', "import { defineSchema } from 'convex/server'; export default defineSchema({})"],
    [
      'convex.config.ts',
      "import { defineComponent } from 'convex/server'; export default defineComponent('unmounted')",
    ],
  ]) {
    const file = `convex/unmounted/${name}`
    put(file, source)
    track(directory, file)
    const denied = row('dead-code', directory)
    expect(denied.output).toContain(`${file}|files|${file}`)
    expect(denied.status).toBe(1)
    rmSync(join(directory, file))
  }
  expect(row('dead-code', directory).status).toBe(0)
})

it('admits direct registrar aliases but rejects local lookalikes, wrappers and skipped modules', () => {
  const file = 'convex/functions.ts'
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
    'index.ts': 'console.log(1)',
    [file]:
      "import { queryGeneric as ask } from 'convex/server'; export const entry = ask({ args: {}, handler: () => null })",
  })
  expect(row('dead-code', directory).status).toBe(0)
  put(
    file,
    'function ask(value) { return value }; export const entry = ask({ args: {}, handler: () => null })',
  )
  expect(row('dead-code', directory).output).toContain(`${file}|files|${file}`)
  put(
    file,
    "import { queryGeneric as ask } from 'convex/server'; const alias = ask; export const entry = alias({ args: {}, handler: () => null })",
  )
  const unsupported = row('dead-code', directory)
  expect(unsupported.output).toContain('Unsupported Convex 1.32.0 authority')
  expect(unsupported.status).toBe(1)
  rmSync(join(directory, file))
  put(
    'convex/functions.test.ts',
    "import { queryGeneric as ask } from 'convex/server'; export const entry = ask({ args: {}, handler: () => null })",
  )
  expect(row('dead-code', directory).output).toContain(
    'convex/functions.test.ts|files|convex/functions.test.ts',
  )
})

it('checks canonical generated mappings and rejects unsupported functions-root configuration', () => {
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
    'index.ts': 'console.log(1)',
    'convex/_generated/server.js': 'export const query = (value) => value',
    'convex/functions.ts':
      "import { query } from './_generated/server'; export const entry = query({})",
  })
  expect(row('dead-code', directory).output).toContain('generated_mapping')
  const builders = [
    'query',
    'internalQuery',
    'mutation',
    'internalMutation',
    'action',
    'internalAction',
    'httpAction',
  ]
  put(
    'convex/_generated/server.js',
    `import { ${builders.map((name) => `${name}Generic`).join(', ')} } from 'convex/server'; ${builders.map((name) => `export let ${name} = ${name}Generic`).join('; ')}; query = (value) => value`,
  )
  expect(row('dead-code', directory).output).toContain('Unsupported Convex 1.32.0 authority')
  rmSync(join(directory, 'convex/_generated/server.js'))
  rmSync(join(directory, 'convex/functions.ts'))
  put('convex.json', '{"functions":"other"}')
  track(directory, 'convex.json')
  expect(row('dead-code', directory).output).toContain('functions root')
})

it('rejects an unused dependency and admits an actual dependency import', () => {
  const { directory, put } = fixture({
    'index.ts': 'console.log(1)',
    'package.json': '{"name":"fixture","type":"module","dependencies":{"zod":"3.25.76"}}',
  })
  const denied = row('dead-code', directory)
  expect(denied.output).toContain('package.json|dependencies|zod')
  expect(denied.status).toBe(1)
  put('index.ts', "import { z } from 'zod'; console.log(z.string())")
  expect(row('dead-code', directory).status).toBe(0)
})

it('rejects TypeScript configuration that substitutes a local lookalike for canonical registrars', () => {
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
    'index.ts': "import { v } from 'convex/values'; console.log(v.string())",
    'tsconfig.json':
      '{"compilerOptions":{"baseUrl":".","paths":{"convex/server":["shared/lookalike.ts"]}}}',
    'convex/functions.ts':
      "import { queryGeneric as ask } from 'convex/server'; export const unused = ask({ args: {}, handler: () => null })",
    'shared/lookalike.ts': 'export const queryGeneric = (value) => value',
  })
  const denied = row('dead-code', directory)
  expect(denied.output).toContain('Unsupported Convex 1.32.0 authority')
  expect(denied.status).toBe(1)
  put('tsconfig.json', readFileSync(join(root, 'tsconfig.json')))
  put(
    'index.ts',
    "import { v } from 'convex/values'; import { queryGeneric } from './shared/lookalike'; console.log(v.string(), queryGeneric(1))",
  )
  expect(row('dead-code', directory).status).toBe(0)
})

it('refuses ignored untracked component configuration that changes discovery of selected registrations', () => {
  const builders = [
    'query',
    'internalQuery',
    'mutation',
    'internalMutation',
    'action',
    'internalAction',
    'httpAction',
  ]
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
    'index.ts': "import { v } from 'convex/values'; console.log(v.string())",
    'convex/_generated/server.ts': `export { ${builders.map((name) => `${name}Generic as ${name}`).join(', ')} } from 'convex/server'`,
    'convex/nested/functions.ts':
      "import { query } from '../_generated/server'; export const entry = query({ args: {}, handler: () => null })",
  })
  const native = row('dead-code', directory)
  expect(native.status, native.output).toBe(0)
  put('.gitignore', 'node_modules/\n.quality-output/\nconvex/nested/convex.config.ts\n')
  put(
    'convex/nested/convex.config.ts',
    "import { defineComponent } from 'convex/server'; export default defineComponent('unmounted')",
  )
  expect(row('dead-code', directory).output).toContain(
    'source_identity default/component outside tracked source population',
  )
})

it.each(
  ['nested', '_generated'].flatMap((scope) =>
    ['tracked', 'untracked', 'ignored'].map((population) => [scope, population]),
  ),
)('rejects effective nested TypeScript configuration at %s scope (%s)', (scope, population) => {
  const builders = [
    'query',
    'internalQuery',
    'mutation',
    'internalMutation',
    'action',
    'internalAction',
    'httpAction',
  ]
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
    'index.ts': "import { v } from 'convex/values'; console.log(v.string())",
    'convex/_generated/server.js': `export { ${builders.map((name) => `${name}Generic as ${name}`).join(', ')} } from 'convex/server'`,
    'convex/nested/functions.ts':
      scope === '_generated'
        ? "import { query as ask } from '../_generated/server'; export const entry = ask({ args: {}, handler: () => null })"
        : "import { queryGeneric as ask } from 'convex/server'; export const entry = ask({ args: {}, handler: () => null })",
  })
  const admitted = row('dead-code', directory)
  expect(admitted.status, admitted.output).toBe(0)
  const config = `convex/${scope}/tsconfig.json`
  put(config, '{}')
  if (population === 'tracked') {
    const added = spawnSync('git', ['add', config], { cwd: directory, encoding: 'utf8' })
    expect(added.status, added.stderr).toBe(0)
  }
  if (population === 'ignored') put('.gitignore', `node_modules/\n.quality-output/\n${config}\n`)
  const denied = row('dead-code', directory)
  expect(denied.status, denied.output).toBe(1)
  expect(denied.output).toContain(`Unsupported Convex 1.32.0 authority in ${config}`)
})

it('validates .js root defaults, rejects ambiguous slots and refuses undeclared component installation', () => {
  const { directory, put } = fixture({
    'package.json': '{"name":"fixture","type":"module","dependencies":{"convex":"^1.32.0"}}',
    'index.ts': 'console.log(1)',
    'convex/schema.js':
      "import { defineSchema as schema } from 'convex/server'; export default schema({})",
    'convex/auth.config.js': 'export default { providers: [] }',
  })
  expect(row('dead-code', directory).status).toBe(0)
  put('convex/auth.config.ts', 'export default { providers: [] }')
  expect(row('dead-code', directory).output).toContain('source_identity ambiguous default siblings')
  rmSync(join(directory, 'convex/auth.config.ts'))
  put('convex/auth.config.js', 'export default { unrelated: true }')
  expect(row('dead-code', directory).output).toContain('value_role auth providers')
  put('convex/auth.config.js', 'export default { providers: [] }')
  put(
    'convex/convex.config.ts',
    "import { defineApp } from 'convex/server'; import component from './local/convex.config'; const app = defineApp(); app.use(component); export default app",
  )
  put(
    'convex/local/convex.config.ts',
    "import { defineComponent } from 'convex/server'; export default defineComponent('local')",
  )
  track(directory, 'convex/convex.config.ts', 'convex/local/convex.config.ts')
  const installed = row('dead-code', directory)
  expect(installed.status).toBe(1)
  expect(installed.output).toContain('import_binding')
})

it('accounts for the declared QA executable without admitting adjacent unused helpers or exports', () => {
  const { directory, put } = fixture({
    'package.json':
      '{"name":"fixture","type":"module","dependencies":{"@playwright/test":"1.58.2"}}',
    'index.ts': 'console.log(1)',
    'qa/acceptance/28/digest.mjs': "import { value } from './helper.mjs'; console.log(value)",
    'qa/acceptance/28/helper.mjs': 'export const value = 73',
    'qa/acceptance/28/playwright.config.ts':
      "import { defineConfig } from '@playwright/test'; export default defineConfig({ testDir: '.', testMatch: /journeys\\.spec\\.ts/ })",
    'qa/acceptance/28/journeys.spec.ts': 'console.log(1)',
  })
  expect(row('dead-code', directory).status).toBe(0)
  put('qa/acceptance/28/helper.mjs', 'export const value = 73; export const unused = 79')
  expect(row('dead-code', directory).output).toContain('qa/acceptance/28/helper.mjs|exports|unused')
  put('qa/acceptance/28/helper.mjs', 'export const value = 73')
  put('qa/acceptance/28/unmounted.mjs', 'export const unused = 83')
  expect(row('dead-code', directory).output).toContain(
    'qa/acceptance/28/unmounted.mjs|files|qa/acceptance/28/unmounted.mjs',
  )
})

function acceptanceFixture(config, specs = ['journeys', 'rerun']) {
  return fixture({
    'package.json':
      '{"name":"fixture","type":"module","dependencies":{"@playwright/test":"1.58.2"}}',
    'index.ts': 'console.log(1)',
    'qa/acceptance/160/playwright.config.ts': config,
    'qa/acceptance/160/artifact.mjs': 'console.log(2)',
    'qa/acceptance/support/playwright-config.ts': readFileSync(
      'qa/acceptance/support/playwright-config.ts',
      'utf8',
    ),
    ...Object.fromEntries(
      specs.map((name) => [`qa/acceptance/160/${name}.spec.ts`, 'console.log(3)']),
    ),
  })
}

const sharedAcceptanceConfig = "import { acceptanceConfig } from '../support/playwright-config'"
const twoAcceptanceSpecs = '/(?:journeys|rerun)\\.spec\\.ts/'

it.each([
  ['shared defaults', `${sharedAcceptanceConfig}; export default acceptanceConfig()`],
  [
    'shared options',
    `${sharedAcceptanceConfig}; export default acceptanceConfig({ testMatch: ${twoAcceptanceSpecs} })`,
  ],
  [
    'local declarations after shared defaults',
    `${sharedAcceptanceConfig}; import { defineConfig } from '@playwright/test'; export default defineConfig({ ...acceptanceConfig(), testDir: '.', testMatch: ${twoAcceptanceSpecs} })`,
  ],
])('accounts for a ticket acceptance suite with %s', (kind, config) => {
  const { directory } = acceptanceFixture(
    config,
    kind === 'shared defaults' ? ['journeys'] : undefined,
  )
  const result = row('dead-code', directory)
  expect(result.output).toContain('dead-code: PASS')
  expect(result.status).toBe(0)
})

it('rejects an acceptance config with a wildcard matcher', () => {
  const { directory } = acceptanceFixture(
    `${sharedAcceptanceConfig}; export default acceptanceConfig({ testMatch: /.*\\.spec\\.ts/ })`,
  )
  const result = row('dead-code', directory)
  expect(result.status).toBe(1)
  expect(result.output).toContain('playwright.config.ts: unsupported testMatch')
})

it('rejects an acceptance config if any declared spec is missing from the selection', () => {
  const { directory } = acceptanceFixture(
    `${sharedAcceptanceConfig}; export default acceptanceConfig({ testMatch: ${twoAcceptanceSpecs} })`,
    ['journeys'],
  )
  const result = row('dead-code', directory)
  expect(result.status).toBe(1)
  expect(result.output).toContain('playwright.config.ts: expected the declared rerun.spec.ts entry')
})

it('rejects duplication involving a changed file and admits original code', () => {
  const block = Array.from(
    { length: 20 },
    (_, index) => `console.log('distinct operation ${index}', ${index} * 7)`,
  ).join('\n')
  const { directory, put } = fixture({ 'shared/original.ts': block })
  put('shared/copy.ts', block)
  const denied = row('duplication', directory)
  expect(denied.output).toMatch(/duplication regression|duplication: new files must be clean/)
  expect(denied.status).toBe(1)
  put('shared/copy.ts', 'console.log("unique")')
  expect(row('duplication', directory).status).toBe(0)
})

it('rejects jscpd directives in comments and strings and admits unsuppressed unique source', () => {
  const marker = (kind) => 'jscpd' + ':ignore-' + kind
  const block = Array.from(
    { length: 24 },
    (_, index) => `console.log('directive operation ${index}', ${index} * 29)`,
  ).join('\n')
  const { directory, put } = fixture({ 'shared/original.ts': block })
  put('shared/copy.ts', `// ${marker('start')}\n${block}\n// ${marker('end')}`)
  const denied = row('duplication', directory)
  expect(denied.output).toContain('jscpd suppression')
  expect(denied.status).toBe(1)
  put('shared/copy.ts', `const marker = '${marker('start')}'\n${block}\n'${marker('end')}'`)
  expect(row('duplication', directory).output).toContain('jscpd suppression')
  put('shared/copy.ts', 'console.log("unique unsuppressed control")')
  expect(row('duplication', directory).status).toBe(0)
})

it('enforces module entry points and resolves Nuxt aliases before checking server imports', () => {
  const { directory, put } = fixture({
    'app/modules/feature/detail.ts': 'export const value = 1',
    'app/modules/feature/index.ts': "export { value } from './detail'",
    'app/consumer.ts': "import { value } from '~/modules/feature/detail'; console.log(value)",
  })
  expect(row('boundaries', directory).status).toBe(1)
  put('app/consumer.ts', "import { value } from '~/modules/feature'; console.log(value)")
  const admitted = row('boundaries', directory)
  expect(admitted.output).toContain('boundaries: PASS')
  expect(admitted.status).toBe(0)
  put('server/secret.ts', 'export const secret = 1')
  put('app/consumer.ts', "import { secret } from '~~/server/secret'; console.log(secret)")
  const denied = row('boundaries', directory)
  expect(denied.output).toContain('client-entry')
  expect(denied.status).toBe(1)
})

it.each([
  ['app', './modules/feature+v1/impl'],
  ['app', './modules/feature+v1/impl/index'],
  ['server', './modules/feature+v1/impl'],
  ['server', './modules/feature+v1/impl/index'],
  ['shared', './modules/feature+v1/impl'],
  ['shared', './modules/feature+v1/impl/index'],
])('requires the %s module root entry instead of %s', (scope, nested) => {
  const consumer = `${scope}/consumer.ts`
  const { directory, put } = fixture({
    [`${scope}/modules/feature+v1/impl/index.ts`]: 'export const value = 1',
    [`${scope}/modules/feature+v1/index.ts`]: "export { value } from './impl'",
    [consumer]: "import { value } from './modules/feature+v1'; console.log(value)",
  })
  expect(row('boundaries', directory).status).toBe(0)
  put(consumer, `import { value } from '${nested}'; console.log(value)`)
  const denied = row('boundaries', directory)
  expect(denied.status, denied.output).toBe(1)
  expect(denied.output).toContain(`entry:${scope}/modules/feature+v1/`)
  put(consumer, "import { value } from './modules/feature+v1'; console.log(value)")
  expect(row('boundaries', directory).status).toBe(0)
})

it.each(['app', 'server', 'shared'])(
  'admits a %s module root entry backed by its own private implementation',
  (scope) => {
    const consumer = `${scope}/consumer.ts`
    const { directory, put } = fixture({
      [`${scope}/modules/feature/private/value.ts`]: 'export const value = 1',
      [`${scope}/modules/feature/index.ts`]: "export { value } from './private/value'",
      [consumer]: "import { value } from './modules/feature/index'; console.log(value)",
    })
    const admitted = row('boundaries', directory)
    expect(admitted.output).toContain('boundaries: PASS')
    expect(admitted.status).toBe(0)
    put(consumer, "import { value } from './modules/feature/private/value'; console.log(value)")
    const denied = row('boundaries', directory)
    expect(denied.status, denied.output).toBe(1)
    expect(denied.output).toContain(`entry:${scope}/modules/feature/`)
  },
)

it('requires paid-down inherited dead-code allowances to be lowered', () => {
  const file = 'shared/types/workspace-summary.ts'
  const { directory, put } = fixture({
    [file]: 'export const value = 1',
    'index.ts': 'console.log(1)',
  })
  const baseline = (counts) =>
    put(
      'scripts/quality/baselines/dead-code.json',
      JSON.stringify({
        date: '2026-11-21',
        commit: '1b335bface0686641850ea8cd23aa5c5dea4e45c',
        counts,
      }),
    )
  baseline({ [`${file}|files|${file}`]: 1 })
  expect(row('dead-code', directory).status).toBe(0)
  put('index.ts', `import { value } from './${file}'; console.log(value)`)
  const denied = row('dead-code', directory)
  expect(denied.output).toContain('lower allowance to 0')
  expect(denied.status).toBe(1)
  baseline({})
  expect(row('dead-code', directory).status).toBe(0)
})

it('does not charge unchanged duplication and detects changed copies across directories', () => {
  const block = Array.from(
    { length: 20 },
    (_, index) => `console.log('another operation ${index}', ${index} + 42)`,
  ).join('\n')
  const { directory, put } = fixture({ 'shared/first.ts': block, 'server/second.ts': block })
  expect(row('duplication', directory).status).toBe(0)
  put('server/new.ts', block)
  const denied = row('duplication', directory)
  expect(denied.output).toMatch(/duplication regression|duplication: new files must be clean/)
  expect(denied.status).toBe(1)
})

for (const name of ['boundaries', 'dead-code', 'duplication']) {
  it('refuses ' + name + ' baseline writers in CI', () => {
    const { directory } = fixture({ 'index.ts': 'console.log(1)' })
    const result = spawnSync(
      process.execPath,
      [join(root, `scripts/quality/${name}.mjs`), '--write-baseline'],
      { cwd: directory, encoding: 'utf8', env: { ...process.env, CI: '' } },
    )
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('writer flags are forbidden in CI')
  })
}

it('rejects a new file even if a local dead-code allowance was added', () => {
  const file = 'shared/new-debt.ts'
  const { directory, put } = fixture({
    [file]: 'export const value = 1',
    'index.ts': 'console.log(1)',
  })
  put(
    'scripts/quality/baselines/dead-code.json',
    JSON.stringify({
      date: '2026-11-21',
      commit: '1b335bface0686641850ea8cd23aa5c5dea4e45c',
      counts: { [`${file}|files|${file}`]: 1 },
    }),
  )
  const denied = row('dead-code', directory)
  expect(denied.output).toContain('new files must be clean')
  expect(denied.status).toBe(1)
})

it('requires removed duplication debt to lower both affected file allowances', () => {
  const block = Array.from(
    { length: 20 },
    (_, index) => `console.log('inherited operation ${index}', ${index} * 13)`,
  ).join('\n')
  const file = 'shared/types/workspace-summary.ts'
  const { directory, put } = fixture({
    [file]: block,
    'shared/types/recommendation-run-comparison.ts': block,
  })
  expect(
    row('duplication', directory, { CI: undefined, GITHUB_ACTIONS: undefined }, [
      '--write-baseline',
    ]).status,
  ).toBe(0)
  expect(row('duplication', directory).status).toBe(0)
  put(file, 'console.log("debt removed")')
  const denied = row('duplication', directory)
  expect(denied.output).toContain('lower allowance to 0')
  expect(denied.status).toBe(1)
  put(
    'scripts/quality/baselines/duplication.json',
    JSON.stringify({
      date: '2026-11-21',
      commit: '1b335bface0686641850ea8cd23aa5c5dea4e45c',
      counts: {},
    }),
  )
  expect(row('duplication', directory).status).toBe(0)
})

it('retires both clone allowances on an archive rename and rejects their later restoration', () => {
  const block = Array.from(
    { length: 24 },
    (_, index) => `console.log('archive operation ${index}', ${index} * 19)`,
  ).join('\n')
  const file = 'shared/types/workspace-summary.ts'
  const { directory, put } = fixture({
    [file]: block,
    'shared/types/recommendation-run-comparison.ts': block,
  })
  expect(
    row('duplication', directory, { CI: undefined, GITHUB_ACTIONS: undefined }, [
      '--write-baseline',
    ]).status,
  ).toBe(0)
  const move = spawnSync('git', ['mv', file, 'shared/types/archive.txt'], { cwd: directory })
  expect(move.status).toBe(0)
  const denied = row('duplication', directory)
  expect(denied.output).toContain('lower allowance to 0')
  expect(denied.status).toBe(1)
  put(
    'scripts/quality/baselines/duplication.json',
    JSON.stringify({
      date: '2026-11-21',
      commit: '1b335bface0686641850ea8cd23aa5c5dea4e45c',
      counts: {},
    }),
  )
  expect(row('duplication', directory).status).toBe(0)
  put(file, block)
  expect(row('duplication', directory).status).toBe(1)
  rmSync(join(directory, file))
  expect(row('duplication', directory).status).toBe(0)
})
