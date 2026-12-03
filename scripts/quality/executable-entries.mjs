import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import ts from 'typescript'

const acceptanceConfigPath = 'qa/acceptance/support/playwright-config.ts'
const acceptanceImport = '../support/playwright-config'
const nuxtLayer = 'qa/acceptance/160/dev-runtime/nuxt.config.ts'
const nuxtLauncher = 'qa/acceptance/74/runtime.mjs'
const sharedOptions = new Set(['testMatch', 'timeout', 'grep', 'mobileGrepInvert'])
const exactMatch = /^\/(?:([a-z0-9-]+)|\(\?:([a-z0-9-]+(?:\|[a-z0-9-]+)+)\))\\\.spec\\\.ts\/$/

function source(file) {
  const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  if (ast.parseDiagnostics.length) throw new Error(`${file}: executable source could not be parsed`)
  return ast
}

function imports(ast, module, name) {
  const imported = new Set()
  for (const statement of ast.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      statement.moduleSpecifier.text !== module ||
      statement.importClause?.isTypeOnly
    )
      continue
    const bindings = statement.importClause?.namedBindings
    if (!bindings || !ts.isNamedImports(bindings)) continue
    for (const item of bindings.elements) {
      if (!item.isTypeOnly && (item.propertyName ?? item.name).text === name)
        imported.add(item.name.text)
    }
  }
  return imported
}

function calls(expression, names) {
  return (
    expression &&
    ts.isCallExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    names.has(expression.expression.text)
  )
}

function objectArgument(call) {
  const [argument] = call.arguments
  if (call.arguments.length !== 1 || !ts.isObjectLiteralExpression(argument))
    throw new Error(
      `${call.getSourceFile().fileName}: unsupported Playwright configuration authority`,
    )
  return argument.properties
}

function namedProperties(properties, ast) {
  const named = new Map()
  for (const property of properties) {
    const name = property.name
    if (!name || !(ts.isIdentifier(name) || ts.isStringLiteral(name)) || named.has(name.text))
      throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
    named.set(name.text, property)
  }
  return named
}

function initializer(properties, name) {
  const property = properties.get(name)
  return property && ts.isPropertyAssignment(property) ? property.initializer : undefined
}

function sharedConfigMatch(call, selected) {
  const ast = call.getSourceFile()
  if (!selected.has(acceptanceConfigPath))
    throw new Error(`${ast.fileName}: expected the shared Playwright config in the selection`)
  if (!call.arguments.length) return sharedDefaultMatch()
  const options = namedProperties(objectArgument(call), ast)
  for (const [name, option] of options) {
    if (!sharedOptions.has(name) || (name === 'testMatch' && !ts.isPropertyAssignment(option)))
      throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
  }
  const defaultMatch = sharedDefaultMatch()
  return initializer(options, 'testMatch') ?? defaultMatch
}

function sharedDefaultMatch() {
  const ast = source(acceptanceConfigPath)
  const helper = ast.statements.find(
    (statement) =>
      ts.isFunctionDeclaration(statement) &&
      statement.name?.text === 'acceptanceConfig' &&
      statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword),
  )
  const binding = helper?.parameters[0]?.name
  const matcher =
    binding && ts.isObjectBindingPattern(binding)
      ? binding.elements.find(
          ({ name, propertyName }) => !propertyName && name.getText(ast) === 'testMatch',
        )
      : undefined
  const returns = helper?.body?.statements.filter(ts.isReturnStatement) ?? []
  const result = returns[0]?.expression
  if (
    !matcher?.initializer ||
    returns.length !== 1 ||
    !calls(result, imports(ast, '@playwright/test', 'defineConfig'))
  )
    throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
  const properties = namedProperties(objectArgument(result), ast)
  const match = properties.get('testMatch')
  if (!match || !ts.isShorthandPropertyAssignment(match))
    throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
  requireSharedProjectScopes(properties, ast)
  requireLocalTestDir(properties, ast)
  return matcher.initializer
}

function requireSharedProjectScopes(properties, ast) {
  if (properties.has('testIgnore'))
    throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
  if (!properties.has('projects')) return
  const projects = initializer(properties, 'projects')
  if (!projects || !ts.isArrayLiteralExpression(projects))
    throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
  for (const project of projects.elements) {
    if (!ts.isObjectLiteralExpression(project))
      throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
    const named = namedProperties(project.properties, ast)
    if (['testDir', 'testMatch', 'testIgnore'].some((name) => named.has(name)))
      throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
  }
}

function requireLocalTestDir(properties, ast) {
  const testDir = initializer(properties, 'testDir')
  if (!testDir || !ts.isStringLiteral(testDir) || testDir.text !== '.')
    throw new Error(`${ast.fileName}: expected a literal testDir of '.'`)
}

function defaultExport(ast) {
  const exports = ast.statements.filter(
    (statement) => ts.isExportAssignment(statement) && !statement.isExportEquals,
  )
  return exports.length === 1 ? exports[0].expression : undefined
}

function declaredMatch(ast, selected) {
  const expression = defaultExport(ast)
  const shared = imports(ast, acceptanceImport, 'acceptanceConfig')
  if (calls(expression, shared)) return sharedConfigMatch(expression, selected)
  if (!calls(expression, imports(ast, '@playwright/test', 'defineConfig')))
    throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
  const properties = [...objectArgument(expression)]
  const first = properties[0]
  if (first && ts.isSpreadAssignment(first) && calls(first.expression, shared)) {
    sharedConfigMatch(first.expression, selected)
    properties.shift()
  }
  const named = namedProperties(properties, ast)
  if (named.has('projects') || named.has('testIgnore'))
    throw new Error(`${ast.fileName}: unsupported Playwright configuration authority`)
  requireLocalTestDir(named, ast)
  return initializer(named, 'testMatch')
}

function verifySpecs(file, match, selected) {
  const literal = match && ts.isRegularExpressionLiteral(match) && match.text
  const names = literal && exactMatch.exec(literal)
  if (!names) throw new Error(`${file}: unsupported testMatch`)
  const specs = (names[1] ?? names[2]).split('|').map((name) => `${name}.spec.ts`)
  const directory = dirname(file)
  for (const spec of specs)
    if (!selected.has(`${directory}/${spec}`))
      throw new Error(`${file}: expected the declared ${spec} entry in the same directory`)
  const matcher = new RegExp(literal.slice(1, -1))
  const exact = new Set(specs.map((spec) => `${directory}/${spec}`))
  for (const candidate of selected)
    if (candidate.startsWith(`${directory}/`) && matcher.test(candidate) && !exact.has(candidate))
      throw new Error(`${file}: testMatch also selects ${candidate}`)
}

function literalText(node, value) {
  return node && ts.isStringLiteral(node) && node.text === value
}

function joinedFromRoot(node, value) {
  if (!node || !ts.isCallExpression(node) || node.arguments.length !== 2) return false
  const [root, path] = node.arguments
  return (
    node.expression.getText() === 'path.join' &&
    root.getText() === 'root' &&
    literalText(path, value)
  )
}

function startsNuxtLayer(node) {
  if (!ts.isCallExpression(node) || node.expression.getText() !== 'service') return false
  const [name, command] = node.arguments
  if (!literalText(name, 'app') || !command || !ts.isConditionalExpression(command)) return false
  const { whenTrue } = command
  if (!ts.isArrayLiteralExpression(whenTrue)) return false
  const [executable, cli, mode] = whenTrue.elements
  const extendsAt = whenTrue.elements.findIndex((element) => literalText(element, '--extends'))
  return (
    executable?.getText() === 'process.execPath' &&
    joinedFromRoot(cli, 'node_modules/nuxt/bin/nuxt.mjs') &&
    literalText(mode, 'dev') &&
    extendsAt > 2 &&
    joinedFromRoot(whenTrue.elements[extendsAt + 1], dirname(nuxtLayer))
  )
}

function nuxtLayerDefault(selected) {
  const config = defaultExport(source(nuxtLayer))
  const hasLayerLaunch = (node) => startsNuxtLayer(node) || ts.forEachChild(node, hasLayerLaunch)
  if (
    !config ||
    !ts.isObjectLiteralExpression(config) ||
    !selected.has(nuxtLauncher) ||
    !hasLayerLaunch(source(nuxtLauncher))
  )
    throw new Error(`${nuxtLayer}: expected a Nuxt dev layer loaded by ${nuxtLauncher}`)
  return { file: nuxtLayer, name: 'default', kind: 'nuxt-layer' }
}

export function executableDefaults(selected) {
  const selection = new Set(selected)
  const entries = selected
    .filter((file) => /^qa\/acceptance\/[0-9]+\/playwright\.config\.ts$/.test(file))
    .map((file) => {
      verifySpecs(file, declaredMatch(source(file), selection), selection)
      return { file, name: 'default', kind: 'playwright-config' }
    })
  if (selection.has(nuxtLayer)) entries.push(nuxtLayerDefault(selection))
  return entries
}
