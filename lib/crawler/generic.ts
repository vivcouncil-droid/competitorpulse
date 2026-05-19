import { chromium } from 'playwright'
import type { CrawlParams, CrawlResult, TripResult } from './types'

export async function crawlGeneric(domain: string, params: CrawlParams): Promise<CrawlResult> {
  const start = Date.now()
  const { fromCity, toCity, date } = params

  const urls = [
    `https://${domain}/search?from=${fromCity}&to=${toCity}&date=${date}`,
    `https://${domain}/en/search?origin=${fromCity}&destination=${toCity}&departure=${date}`,
    `https://${domain}/tickets/${fromCity.toLowerCase()}-${toCity.toLowerCase()}?date=${date}`,
  ]

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox','--disable-setuid-sandbox'],
  })

  for (const url of urls) {
    try {
      const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      })
      const page    = await context.newPage()
      const prices: number[] = []

      page.on('response', async r => {
        if (r.status()===200 && (r.headers()['content-type']??'').includes('json')) {
          try { prices.push(...walkForPrices(await r.json())) } catch {}
        }
      })

      await page.goto(url, { waitUntil:'networkidle', timeout:30000 })
      await page.waitForTimeout(3000)

      const domPrices = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[class*="price"],[data-price],[itemprop="price"]'))
          .map(el => parseFloat((el.textContent??'').replace(/[^0-9.]/g,'')))
          .filter(p => !isNaN(p) && p > 0 && p < 5000)
      )

      await context.close()

      const all = [...prices, ...domPrices]
      if (all.length > 0) {
        await browser.close()
        const trips: TripResult[] = all.map(priceEur => ({
          competitor:'generic', departureTime:'', arrivalTime:null, durationMin:null,
          priceEur, currency:'EUR', operator:null, isDirect:true,
          hasPromo:false, promoLabel:null, seatClass:null, availableSeats:null,
        }))
        return { competitor:domain, params, trips, crawledAt:new Date(), success:true,
          error:'Generic crawl — departure times unavailable', durationMs:Date.now()-start }
      }
    } catch {}
  }

  await browser.close()
  return { competitor:domain, params, trips:[], crawledAt:new Date(), success:false,
    error:'No data extracted — site may need a purpose-built crawler', durationMs:Date.now()-start }
}

function walkForPrices(obj: any): number[] {
  const out: number[] = []
  if (!obj || typeof obj !== 'object') return out
  for (const [k, v] of Object.entries(obj)) {
    if (['price','amount','fare'].includes(k) && typeof v === 'number' && v > 0 && v < 5000) out.push(v)
    else out.push(...walkForPrices(v))
  }
  return out
}
