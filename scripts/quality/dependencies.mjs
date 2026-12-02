import { createHash } from 'node:crypto'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { parse as parseAudit } from './audit.parser.mjs'
import { parse as parseLicenses } from './licenses.parser.mjs'
import { parse as parseFrozenInstall } from './frozen-install.parser.mjs'
import { json, main, outputDir, run, writeJSON, writingBaseline } from './common.mjs'

import { auditPackages, licenseScanDirectory, packageInventory } from './package-inventory.mjs'

const expiry = '2027-01-16'
const reason =
  'Existing dependency debt at adoption; ratchet under #23, remediation under #22. No new package/version/path allowance.'
const path = 'scripts/quality/baselines/dependencies.json'
const permittedLicenses = new Set([
  'MIT',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'CC0-1.0',
  'Unlicense',
  'Python-2.0',
  'BlueOak-1.0.0',
  '(MIT OR Apache-2.0)',
  '(Apache-2.0 OR MIT)',
  '(MIT AND Zlib)',
  '(MIT OR CC0-1.0)',
])

function auditFindings(audit) {
  const findings = {}
  for (const advisory of Object.values(audit.advisories)) {
    if (!['high', 'critical'].includes(advisory.severity)) continue
    for (const finding of advisory.findings) {
      const key = `${advisory.github_advisory_id}|${advisory.module_name}@${finding.version}`
      findings[key] = [...new Set([...(findings[key] ?? []), ...finding.paths])].sort()
    }
  }
  return findings
}

// Extend recognition deliberately against SPDX; recognising an identifier never permits it.
const recognisedIdentifiers = {
  licenses: new Set([
    ...[...permittedLicenses].filter((license) => !license.includes(' ')),
    'Zlib',
    'MIT-0',
    'CC-BY-4.0',
    'EPL-2.0',
    'MPL-2.0',
    'LGPL-3.0-only',
    'GPL-2.0',
    'GPL-2.0-only',
    'GPL-2.0-or-later',
    'GPL-3.0',
    'GPL-3.0-only',
    'GPL-3.0-or-later',
  ]),
  exceptions: new Set(['Classpath-exception-2.0', 'LLVM-exception']),
}

function permittedLicense(expression) {
  const tokens = expression.match(/[A-Za-z0-9][A-Za-z0-9.+-]*|[()]/g) ?? []
  if (tokens.length > 256 || tokens.join('') !== expression.replace(/\s/g, '')) return false
  let index = 0
  const operator = () => tokens[index]?.toUpperCase()

  function primary() {
    const token = tokens[index++]
    if (token === '(') {
      const value = disjunction()
      if (tokens[index++] !== ')') throw new Error('Unclosed licence group')
      return value
    }
    if (!recognisedIdentifiers.licenses.has(token?.replace(/\+$/, '')))
      throw new Error('Unknown licence identifier')
    if (operator() !== 'WITH') return permittedLicenses.has(token)
    index++
    const exception = tokens[index++]
    if (!recognisedIdentifiers.exceptions.has(exception))
      throw new Error('Unknown licence exception')
    return permittedLicenses.has(`${token} WITH ${exception}`)
  }

  function conjunction() {
    let value = primary()
    while (operator() === 'AND') {
      index++
      const right = primary()
      value = value && right
    }
    return value
  }

  function disjunction() {
    let value = conjunction()
    while (operator() === 'OR') {
      index++
      const right = conjunction()
      value = value || right
    }
    return value
  }

  try {
    const value = disjunction()
    return index === tokens.length && (permittedLicenses.has(expression) || value)
  } catch {
    return false
  }
}

function licenseFindings(report) {
  const findings = {}
  for (const [license, packages] of Object.entries(report)) {
    if (permittedLicense(license)) continue
    for (const pkg of packages) {
      for (const version of pkg.versions) findings[`${pkg.name}@${version}|${license}`] = [license]
    }
  }
  return findings
}

function enforce(kind, findings, baseline) {
  const entries = baseline[kind] ?? {}
  for (const [key, entry] of Object.entries(entries)) {
    const deadline = Date.parse(`${entry.expires}T00:00:00Z`)
    if (
      typeof entry.reason !== 'string' ||
      !entry.reason.trim() ||
      !Number.isFinite(deadline) ||
      new Date(deadline).toISOString().slice(0, 10) !== entry.expires ||
      !/^\d{4}-\d{2}-\d{2}$/.test(entry.expires) ||
      deadline <= Date.now()
    )
      throw new Error(`${kind} allowance expired or invalid: ${key}`)
  }
  const failures = []
  for (const [key, paths] of Object.entries(findings)) {
    const allowed = entries[key]?.paths ?? []
    if (paths.some((value) => !allowed.includes(value))) failures.push(key)
  }
  if (failures.length)
    throw new Error(`${kind}: new unallowlisted findings:\n${failures.join('\n')}`)
  console.log(
    `${kind}: PASS (${Object.keys(findings).length} existing exceptions, zero new; expire ${expiry})`,
  )
}

function lockDigest() {
  return createHash('sha256').update(readFileSync('pnpm-lock.yaml')).digest('hex')
}

main(() => {
  const lockBefore = lockDigest()
  const integrity = run('pnpm', [
    'install',
    '--frozen-lockfile',
    '--lockfile-only',
    '--ignore-scripts',
    '--reporter=ndjson',
  ])
  writeFileSync(`${outputDir}/frozen-install.ndjson`, integrity.stdout)
  parseFrozenInstall({
    status: integrity.status,
    stdout: integrity.stdout,
    stderr: integrity.stderr,
    lockBefore,
    lockAfter: lockDigest(),
  })
  const inventory = packageInventory()
  const packages = auditPackages(inventory.lock)
  writeJSON(`${outputDir}/package-inventory.json`, {
    installed: [...inventory.installed.keys()].sort(),
    audit: packages,
  })
  const auditResult = run('pnpm', ['audit', '--audit-level', 'high', '--json'])
  writeFileSync(`${outputDir}/audit.json`, auditResult.stdout)
  const audit = parseAudit({
    packages,
    status: auditResult.status,
    stdout: auditResult.stdout,
    stderr: auditResult.stderr,
  }).stdout
  const directory = licenseScanDirectory(inventory, outputDir)
  let licenses
  try {
    const licenseResult = run('pnpm', ['--dir', directory, 'licenses', 'list', '--json'])
    if (licenseResult.status !== 0 || licenseResult.stderr)
      throw new Error(licenseResult.stdout + licenseResult.stderr)
    writeFileSync(`${outputDir}/licenses.json`, licenseResult.stdout)
    licenses = parseLicenses({
      stdout: licenseResult.stdout,
      packages: [...inventory.installed.keys()],
    })
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
  const findings = {
    advisories: auditFindings(audit),
    licenses: licenseFindings(licenses),
  }
  if (writingBaseline) {
    const baseline = {}
    for (const [kind, values] of Object.entries(findings))
      baseline[kind] = Object.fromEntries(
        Object.entries(values)
          .sort()
          .map(([key, paths]) => [key, { paths, expires: expiry, reason }]),
      )
    writeJSON(path, baseline)
    console.log(
      `dependencies: wrote ${Object.keys(findings.advisories).length} advisory/version and ${Object.keys(findings.licenses).length} license exceptions`,
    )
  } else {
    const baseline = json(path)
    const failures = []
    for (const [kind, values] of Object.entries(findings)) {
      try {
        enforce(kind, values, baseline)
      } catch (error) {
        failures.push(error.message)
      }
    }
    if (failures.length) throw new Error(failures.join('\n'))
  }
})
