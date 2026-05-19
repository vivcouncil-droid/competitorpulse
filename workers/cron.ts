#!/usr/bin/env tsx
import { runScheduledCrawl } from '../lib/crawler'

async function main() {
  console.log(`[Cron] Starting at ${new Date().toISOString()}`)
  await runScheduledCrawl(14)
  console.log('[Cron] Done.')
  process.exit(0)
}

main().catch(err => { console.error('[Cron] Failed:', err); process.exit(1) })
