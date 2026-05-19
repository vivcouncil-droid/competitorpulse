import { Router, Request, Response } from 'express'
import { prisma } from '../../lib/db/client'
import { computeDelta } from '../../lib/crawler'

export const resultsRouter = Router()

resultsRouter.get('/', async (req: Request, res: Response) => {
  const { from, to, date, platform = 'traveling' } = req.query as Record<string, string>

  if (!from || !to || !date) {
    res.status(400).json({ error: 'Missing from, to, or date' })
    return
  }

  try {
    const route = await prisma.route.findUnique({
      where: { fromCity_toCity: { fromCity: from, toCity: to } },
    })

    if (!route) {
      res.json({ trips: [], snapshot: null, competitors: {}, deltas: {}, trend: {} })
      return
    }

    const snapshot = await prisma.snapshot.findFirst({
      where:   { routeId: route.id, travelDate: date },
      orderBy: { crawledAt: 'desc' },
      include: { trips: { orderBy: { priceEur: 'asc' } } },
    })

    if (!snapshot) {
      res.json({ trips: [], snapshot: null, competitors: {}, deltas: {}, trend: {} })
      return
    }

    // Group by competitor
    const byComp: Record<string, any> = {}
    for (const trip of snapshot.trips) {
      if (!byComp[trip.competitor]) {
        byComp[trip.competitor] = { trips: [], minPrice: Infinity, departures: 0, operators: [], hasPromo: false }
      }
      const c = byComp[trip.competitor]
      c.trips.push(trip)
      c.departures++
      c.minPrice = Math.min(c.minPrice, trip.priceEur)
      if (trip.operator && !c.operators.includes(trip.operator)) c.operators.push(trip.operator)
      if (trip.hasPromo) c.hasPromo = true
    }

    // Deltas per competitor
    const deltas: Record<string, any> = {}
    for (const comp of Object.keys(byComp)) {
      deltas[comp] = await computeDelta(route.id, comp)
    }

    // 14-day trend
    const since = new Date()
    since.setDate(since.getDate() - 14)
    const recentSnaps = await prisma.snapshot.findMany({
      where:   { routeId: route.id, crawledAt: { gte: since } },
      orderBy: { crawledAt: 'asc' },
      include: { trips: { select: { competitor: true, priceEur: true } } },
    })

    const trend: Record<string, Record<string, number>> = {}
    for (const snap of recentSnaps) {
      const day = snap.crawledAt.toISOString().split('T')[0]
      if (!trend[day]) trend[day] = {}
      const grouped: Record<string, number[]> = {}
      for (const t of snap.trips) {
        if (!grouped[t.competitor]) grouped[t.competitor] = []
        grouped[t.competitor].push(t.priceEur)
      }
      for (const [comp, prices] of Object.entries(grouped)) {
        trend[day][comp] = Math.min(...prices)
      }
    }

    res.json({
      snapshotId:  snapshot.id,
      crawledAt:   snapshot.crawledAt,
      travelDate:  snapshot.travelDate,
      route:       { fromCity: from, toCity: to },
      competitors: byComp,
      deltas,
      trend,
      platform,
    })
  } catch (err: any) {
    console.error('[/api/results]', err)
    res.status(500).json({ error: err?.message ?? 'Failed to fetch results' })
  }
})
