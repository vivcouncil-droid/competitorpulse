import { Router, Request, Response } from 'express'
import { prisma } from '../../lib/db/client'
import { generateRecommendation } from '../../lib/ai/recommend'
import { computeDelta } from '../../lib/crawler'

export const aiRouter = Router()

aiRouter.post('/', async (req: Request, res: Response) => {
  const { snapshotId, platform } = req.body
  if (!snapshotId) { res.status(400).json({ error: 'Missing snapshotId' }); return }

  try {
    const snapshot = await prisma.snapshot.findUnique({
      where:   { id: snapshotId },
      include: { trips: true, route: true },
    })

    if (!snapshot) { res.status(404).json({ error: 'Snapshot not found' }); return }

    const ourTrips  = snapshot.trips.filter((t: any) => t.competitor === platform)
    const ourMinPrice = ourTrips.length ? Math.min(...ourTrips.map((t: any) => t.priceEur)) : 0

    const compMap: Record<string, { prices: number[]; operators: string[] }> = {}
    for (const trip of snapshot.trips as any[]) {
      if (trip.competitor === platform) continue
      if (!compMap[trip.competitor]) compMap[trip.competitor] = { prices: [], operators: [] }
      compMap[trip.competitor].prices.push(trip.priceEur)
      if (trip.operator && !compMap[trip.competitor].operators.includes(trip.operator)) {
        compMap[trip.competitor].operators.push(trip.operator)
      }
    }

    const competitors = Object.entries(compMap).map(([name, data]) => ({
      name,
      minPrice:   Math.min(...data.prices),
      departures: data.prices.length,
      operators:  data.operators,
    }))

    const delta = await computeDelta(snapshot.routeId, platform)

    const rec = await generateRecommendation(snapshotId, {
      platform,
      fromCity:   snapshot.route.fromCity,
      toCity:     snapshot.route.toCity,
      date:       snapshot.travelDate,
      ourTrips:   { price: ourMinPrice, departures: ourTrips.length },
      competitors,
      delta,
    })

    res.json(rec)
  } catch (err: any) {
    console.error('[/api/ai-recommend]', err)
    res.status(500).json({ error: err?.message ?? 'AI generation failed' })
  }
})
