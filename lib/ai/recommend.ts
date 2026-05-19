import Anthropic from '@anthropic-ai/sdk'
import { prisma } from '../db/client'

const client = new Anthropic()

interface RecommendationInput {
  platform:    string
  fromCity:    string
  toCity:      string
  date:        string
  ourTrips:    { price: number; departures: number }
  competitors: { name: string; minPrice: number; departures: number; operators: string[] }[]
  delta:       { priceChange: number | null; departureChange: number; newOperators: string[] } | null
}

export interface Recommendation {
  gap: string; rootCause: string; action: string; analysis: string
}

export async function generateRecommendation(snapshotId: string, input: RecommendationInput): Promise<Recommendation> {
  const cached = await prisma.aiRecommendation.findUnique({ where: { snapshotId } })
  if (cached) return { gap: cached.gap, rootCause: cached.rootCause, action: cached.action, analysis: cached.analysis }

  const response = await client.messages.create({
    model:      'claude-sonnet-4-20250514',
    max_tokens: 1000,
    system: `You are a competitive intelligence analyst for a travel booking platform.
Analyze route data and provide concise actionable insights.
Respond ONLY in JSON. No markdown, no preamble.`,
    messages: [{ role: 'user', content: buildPrompt(input) }],
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  let parsed: Recommendation
  try {
    parsed = JSON.parse(text.replace(/```json|```/g,'').trim())
  } catch {
    parsed = { gap: 'Unable to parse AI response.', rootCause: '', action: '', analysis: text }
  }

  await prisma.aiRecommendation.upsert({
    where:  { snapshotId },
    create: { snapshotId, platform: input.platform, ...parsed },
    update: { ...parsed },
  })

  return parsed
}

function buildPrompt(input: RecommendationInput): string {
  const our = input.ourTrips.departures > 0
    ? `${input.ourTrips.departures} departures, min price €${input.ourTrips.price.toFixed(2)}`
    : 'No trips in catalog'

  const comps = input.competitors.map(c =>
    `- ${c.name}: ${c.departures} departures, min €${c.minPrice.toFixed(2)}, operators: ${c.operators.join(', ')||'unknown'}`
  ).join('\n')

  const delta = input.delta
    ? `Price change vs prev crawl: ${input.delta.priceChange!=null ? input.delta.priceChange+'%' : 'n/a'}. Departure Δ: ${input.delta.departureChange}. New operators: ${input.delta.newOperators.join(', ')||'none'}.`
    : 'No historical data.'

  return `Route: ${input.fromCity} → ${input.toCity} | Date: ${input.date} | Platform: ${input.platform}
Our position: ${our}
Competitors:\n${comps}
Delta: ${delta}

Return JSON: { "gap": "...", "rootCause": "...", "action": "...", "analysis": "..." }`
}
