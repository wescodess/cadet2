import fs from 'node:fs/promises'
import path from 'node:path'
const root = process.argv[2],
  out = process.argv[3]
const hits = []
async function walk(dir) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) await walk(p)
    else if (/\.(?:m?js|json|html|css|map)$/.test(p)) {
      const text = await fs.readFile(p, 'utf8')
      if (/\/dev\/relay|SharedControlsSpecimen|RelaySpecimen/.test(text))
        hits.push(path.relative(root, p))
    }
  }
}
await walk(path.join(root, '.output'))
await fs.mkdir(path.dirname(out), { recursive: true })
await fs.writeFile(
  out,
  JSON.stringify(
    {
      oracle: '#160 AC4: specimen route available only in development (never in deployed builds)',
      root,
      hits,
    },
    null,
    2,
  ),
)
console.log(JSON.stringify({ hits }))
if (hits.length) process.exitCode = 1
