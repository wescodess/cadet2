import { readFile } from 'node:fs/promises'
import { z } from 'zod'

const accountsSchema = z.record(
  z.record(z.object({ email: z.string().email(), password: z.string().min(1) })),
)

export async function accountFor(project: string, persona: string) {
  const file = z.string().min(1).parse(process.env.QA_ACCOUNTS)
  const accounts = accountsSchema.parse(JSON.parse(await readFile(file, 'utf8')))
  const account = accounts[project]?.[persona]
  if (!account) throw new Error(`Missing account for ${project}/${persona}`)
  return account
}
