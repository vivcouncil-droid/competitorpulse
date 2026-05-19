import { Router, Request, Response } from 'express'
import { prisma } from '../../lib/db/client'

export const competitorsRouter = Router()

competitorsRouter.get('/', async (_req: Request, res: Response) => {
  const competitors = await prisma.trackedCompetitor.findMany({
    where:   { isActive: true },
    orderBy: { addedAt: 'asc' },
  })
  res.json(competitors)
})

competitorsRouter.post('/', async (req: Request, res: Response) => {
  const { domain, name } = req.body
  if (!domain) { res.status(400).json({ error: 'Missing domain' }); return }

  const competitor = await prisma.trackedCompetitor.upsert({
    where:  { domain },
    create: { domain, name: name ?? domain },
    update: { isActive: true, name: name ?? domain },
  })
  res.json(competitor)
})

competitorsRouter.delete('/', async (req: Request, res: Response) => {
  const domain = req.query.domain as string
  if (!domain) { res.status(400).json({ error: 'Missing domain' }); return }

  await prisma.trackedCompetitor.update({
    where: { domain },
    data:  { isActive: false },
  })
  res.json({ ok: true })
})
