import { Router, Request, Response } from 'express'
import { runCrawl } from '../../lib/crawler'

export const crawlRouter = Router()

crawlRouter.post('/', async (req: Request, res: Response) => {
  const { fromCity, toCity, date } = req.body

  if (!fromCity || !toCity || !date) {
    res.status(400).json({ error: 'Missing required fields: fromCity, toCity, date' })
    return
  }

  try {
    const { snapshotId, results } = await runCrawl({ fromCity, toCity, date })

    res.json({
      snapshotId,
      summary: results.map(r => ({
        competitor: r.competitor,
        success:    r.success,
        trips:      r.trips.length,
        durationMs: r.durationMs,
        error:      r.error,
      })),
    })
  } catch (err: any) {
    console.error('[/api/crawl]', err)
    res.status(500).json({ error: err?.message ?? 'Crawl failed' })
  }
})
