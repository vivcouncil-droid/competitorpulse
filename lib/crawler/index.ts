import { prisma } from '../db/client'
import { crawlFlixbus } from './flixbus'
import { crawlOmio } from './omio'
import { crawlGeneric } from './generic'
import type { CrawlParams, CrawlResult, SnapshotDelta } from './types'

const BUILT_IN: Record<string, (p: CrawlParams) => Promise<CrawlResult>> = {
  flixbus: crawlFlixbus,
  omio:    crawlOmio,
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const jitter = (min=1500, max=4000) => sleep(min + Math.random()*(max-min))

export async function runCrawl(params: CrawlParams) {
  console.log(`[Crawl] ${params.fromCity} → ${params.toCity} on ${params.date}`)

  const route = await prisma.route.upsert({
    where:  { fromCity_toCity: { fromCity: params.fromCity, toCity: params.toCity } },
    create: { fromCity: params.fromCity, toCity: params.toCity },
    update: {},
  })

  const snapshot = await prisma.snapshot.create({
    data: { routeId: route.id, travelDate: params.date },
  })

  const tracked = await prisma.trackedCompetitor.findMany({ where: { isActive: true } })
  const results: CrawlResult[] = []

  // Built-in crawlers
  for (const [key, fn] of Object.entries(BUILT_IN)) {
    const isTracked = tracked.some((c: any) => c.domain.includes(key))
    if (!isTracked) continue
    console.log(`[Crawl] ${key}...`)
    const r = await fn(params)
    results.push(r)
    await saveTrips(snapshot.id, r)
    await jitter()
  }

  // Generic crawlers for user-added competitors
  const custom = tracked.filter((c: any) => !Object.keys(BUILT_IN).some(k => c.domain.includes(k)))
  for (const comp of custom as any[]) {
    console.log(`[Crawl] generic: ${comp.domain}`)
    const r = await crawlGeneric(comp.domain, params)
    results.push(r)
    await saveTrips(snapshot.id, r)
    await jitter(2000, 5000)
  }

  console.log(`[Crawl] Done. Snapshot: ${snapshot.id}`)
  return { snapshotId: snapshot.id, results }
}

async function saveTrips(snapshotId: string, result: CrawlResult) {
  if (!result.trips.length) return
  await prisma.trip.createMany({
    data: result.trips.map((t: any) => ({
      snapshotId,
      competitor:     result.competitor,
      platform:       'all',
      departureTime:  t.departureTime,
      arrivalTime:    t.arrivalTime,
      durationMin:    t.durationMin,
      priceEur:       t.priceEur,
      currency:       t.currency,
      operator:       t.operator,
      isDirect:       t.isDirect,
      hasPromo:       t.hasPromo,
      promoLabel:     t.promoLabel,
      seatClass:      t.seatClass,
      availableSeats: t.availableSeats,
    })),
  })
}

export async function computeDelta(routeId: string, competitor: string): Promise<SnapshotDelta | null> {
  const snaps = await prisma.snapshot.findMany({
    where:   { routeId },
    orderBy: { crawledAt: 'desc' },
    take: 2,
    include: { trips: { where: { competitor } } },
  })
  if (snaps.length < 2) return null

  const [latest, previous] = snaps
  const latestTrips  = latest.trips as any[]
  const prevTrips    = previous.trips as any[]

  const latestMin = latestTrips.length ? Math.min(...latestTrips.map((t:any) => t.priceEur)) : null
  const prevMin   = prevTrips.length   ? Math.min(...prevTrips.map((t:any) => t.priceEur))   : null
  const priceChange = latestMin && prevMin ? Math.round(((latestMin-prevMin)/prevMin)*100) : null

  const prevOps = new Set(prevTrips.map((t:any) => t.operator).filter(Boolean))
  const newOperators = [...new Set(
    latestTrips.map((t:any) => t.operator).filter((op:any): op is string => typeof op==='string' && !prevOps.has(op))
  )]

  const since = new Date(); since.setDate(since.getDate()-7)
  const recent = await prisma.snapshot.findMany({
    where: { routeId, crawledAt: { gte: since } },
    include: { trips: { where: { competitor } } },
  })
  const noDataDays = (recent as any[]).filter((s:any) => s.trips.length===0).length

  return {
    priceChange,
    departureChange: latestTrips.length - prevTrips.length,
    newOperators,
    promoDetected: latestTrips.some((t:any) => t.hasPromo),
    noDataDays,
  }
}

export async function runScheduledCrawl(daysAhead = 14) {
  const routes = await prisma.route.findMany()
  const today  = new Date()
  for (const route of routes) {
    for (let d = 0; d <= daysAhead; d++) {
      const date = new Date(today)
      date.setDate(today.getDate() + d)
      await runCrawl({ fromCity: route.fromCity, toCity: route.toCity, date: date.toISOString().split('T')[0] })
      await jitter(3000, 7000)
    }
  }
}
