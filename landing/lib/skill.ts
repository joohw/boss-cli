import { readFile } from 'node:fs/promises'
import path from 'node:path'

export async function readSkill() {
  const skill = await readFile(path.resolve('..', 'skills/boss-cli/SKILL.md'), 'utf8')
  if (!skill.trim()) throw new Error('skills/boss-cli/SKILL.md 为空')
  return skill
}
