import fs from 'node:fs/promises'
import path from 'node:path'
import http from 'node:http'
import { oracle } from './oracles.mjs'

const runtime = process.env.QA_RUNTIME_DIR
const evidence = process.env.QA_EVIDENCE
await fs.mkdir(evidence, { recursive: true })
const accounts = JSON.parse(await fs.readFile(path.join(runtime, 'accounts.json'), 'utf8')).probes
const origin = new URL(process.env.QA_URL)
const results = []
const accepts = ['text/html', 'application/json', '*/*']
const roles = ['anonymous', 'client', 'reviewed']
function request(target, accept, account, method = 'GET', body) {
  return new Promise((resolve, reject) => {
    const headers = { Accept: accept, Connection: 'close' }
    if (account) headers.Cookie = account.cookies.map((c) => `${c.name}=${c.value}`).join('; ')
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      headers['Content-Length'] = Buffer.byteLength(body)
      headers.Origin = origin.origin
    }
    const req = http.request(
      { hostname: origin.hostname, port: origin.port, path: target, method, headers },
      (response) => {
        const chunks = []
        response.on('data', (data) => chunks.push(data))
        response.on('end', () =>
          resolve({
            status: response.statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks).toString(),
          }),
        )
      },
    )
    req.on('error', reject)
    req.setTimeout(15000, () => req.destroy(Error('HTTP timeout')))
    req.end(body)
  })
}
function formatErrors(response, type) {
  const contentType = response.headers['content-type'] || ''
  const errors = []
  if (type === 'empty') {
    if (response.body !== '') errors.push('auth 404 body is not empty')
    if (contentType) errors.push(`empty auth 404 content-type ${contentType}`)
  } else if (!contentType.toLowerCase().startsWith(type))
    errors.push(`content-type ${contentType || '(absent)'}; expected ${type}`)
  if (type === 'application/json') {
    try {
      JSON.parse(response.body)
    } catch {
      errors.push('body is not JSON')
    }
  }
  return errors
}
function responseErrors(response, type, status, account) {
  const errors = formatErrors(response, type)
  const cache = response.headers['cache-control'] || ''
  if (response.status !== status) errors.push(`status ${response.status}; expected ${status}`)
  if (cache !== 'private, no-store') errors.push(`cache ${cache || '(absent)'}`)
  if (foreignIdentityPresent(response.body, account))
    errors.push('another account identity is present')
  const markers = [
    ['__NUXT_DATA__', '__NUXT_DATA__'],
    ['$sauth', '$sauth'],
    [account?.userId, 'caller id'],
    [account?.email, 'caller email'],
  ]
  if (type !== 'text/html')
    for (const [value, label] of markers) {
      if (value && response.body.includes(value)) errors.push(`session marker present: ${label}`)
    }
  return errors
}
function foreignIdentityPresent(body, caller) {
  return Object.values(accounts)
    .filter((account) => account !== caller)
    .some((account) => body.includes(account.userId) || body.includes(account.email))
}
async function probe(group, target, accept, role, type, status, method, body) {
  const account = accounts[role]
  const response = await request(target, accept, account, method, body)
  const contentType = response.headers['content-type'] || ''
  const cache = response.headers['cache-control'] || ''
  const errors = responseErrors(response, type, status, account)
  const id = `${group}-${results.length + 1}`
  await fs.writeFile(path.join(evidence, `${id}.body.txt`), response.body)
  results.push({
    id,
    group,
    target,
    accept,
    role,
    method: method || 'GET',
    expected: { status, type, cache: 'private, no-store' },
    actual: {
      status: response.status,
      contentType,
      cache,
      bodyBytes: Buffer.byteLength(response.body),
      nuxt: response.body.includes('__NUXT_DATA__'),
      sauth: response.body.includes('$sauth'),
      callerId: !!account && response.body.includes(account.userId),
      callerEmail: !!account && response.body.includes(account.email),
      foreignIdentity: foreignIdentityPresent(response.body, account),
    },
    pass: !errors.length,
    errors,
    oracle:
      group === 'raw'
        ? oracle.raw
        : type === 'empty'
          ? oracle.auth
          : group === 'admin'
            ? oracle.admin
            : `${oracle.cache} ${type === 'text/html' ? oracle.page : oracle.api}`,
  })
}
// #190 final comments define statuses/formats; the containment decision lists the retained/disabled API families.
for (const role of roles) {
  if (role !== 'anonymous') {
    const control = await request('/api/auth/get-session', 'application/json', accounts[role])
    if (JSON.parse(control.body)?.user?.id !== accounts[role].userId)
      throw Error(`${role} session control failed`)
    const admission = await request('/api/admin/access', 'application/json', accounts[role])
    await fs.writeFile(
      path.join(evidence, `admission-${role}.json`),
      JSON.stringify({ status: admission.status, body: JSON.parse(admission.body) }, null, 2),
    )
    if (role === 'reviewed' && admission.status !== 200)
      throw Error('Reviewed administrator was not admitted')
  }
  for (const accept of accepts) {
    await probe(
      'matrix',
      '/qa190-does-not-exist',
      accept,
      role,
      accept === 'application/json' ? 'application/json' : 'text/html',
      404,
    )
    await probe('matrix', '/api/qa190-does-not-exist', accept, role, 'application/json', 404)
    await probe('matrix', '/api/admin/qa190-unregistered', accept, role, 'application/json', 404)
    await probe(
      'matrix',
      '/api/admin/pathways/qa190-missing',
      accept,
      role,
      'application/json',
      { anonymous: 401, client: 403, reviewed: 404 }[role],
    )
    await probe('matrix', '/api/auth/qa190-unregistered', accept, role, 'empty', 404)
    await probe(
      'matrix',
      '/api/auth/sign-in/email',
      accept,
      role,
      'application/json',
      400,
      'POST',
      '{}',
    )
    if (role === 'reviewed') {
      await probe(
        'admin',
        '/admin/qa190-does-not-exist',
        accept,
        role,
        accept === 'application/json' ? 'application/json' : 'text/html',
        404,
      )
      await probe(
        'admin',
        '/ai-search/qa190-does-not-exist',
        accept,
        role,
        accept === 'application/json' ? 'application/json' : 'text/html',
        404,
      )
    }
    for (const target of [
      '/./api/x',
      '/x/../api/x',
      '/%2e/api/x',
      '//api/x',
      '/\\api/x',
      '/x/../does-not-exist',
    ])
      await probe('raw', target, accept, role, 'application/json', 404)
  }
}
const groups = Object.fromEntries(
  ['matrix', 'raw', 'admin'].map((g) => {
    const rows = results.filter((r) => r.group === g)
    return [
      g,
      {
        total: rows.length,
        passed: rows.filter((r) => r.pass).length,
        failed: rows.filter((r) => !r.pass).length,
      },
    ]
  }),
)
await fs.writeFile(
  path.join(evidence, 'matrix-results.json'),
  JSON.stringify({ build: process.env.QA_BUILD, origin: origin.origin, groups, results }, null, 2),
)
console.log(JSON.stringify(groups))
process.exitCode = results.some((r) => !r.pass) ? 1 : 0
