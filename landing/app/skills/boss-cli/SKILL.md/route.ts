import { readSkill } from '@/lib/skill'

export const dynamic = 'force-static'

export async function GET() {
  return new Response(await readSkill(), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
}
