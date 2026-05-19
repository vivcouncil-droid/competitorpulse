import { chromium } from 'playwright'
import type { CrawlParams, CrawlResult, TripResult } from './types'

export async function crawlOmio(params: CrawlParams): Promise<CrawlResult> {
  const start = Date.now()
  const url = `https://www.omio.com/en/bus-tickets/${params.fromCity.toLowerCase()}/${params.toCity.toLowerCase()}/${params.date}?pax=1`

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox','--disable-setuid-sandbox','--disable-blink-features=AutomationControlled'],
  })

  try {
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      locale: 'en-GB',
      viewport: { width: 1280, height: 900 },
    })
    const page = await context.newPage()
    const captured: TripResult[] = []

    page.on('response', async response => {
      const u = response.url()
      if ((u.includes('/api/') || u.includes('/graphql')) && response.status() === 200) {
        try {
          const json = await response.json()
          captured.push(...extractOmioTrips(json))
        } catch {}
      }
    })

    await page.goto(url, { waitUntil: 'networkidle', timeout: 35000 })
    await page.waitForTimeout(4000)

    // DOM fallback if XHR capture missed
    if (captured.length === 0) {
      const domTrips = await page.evaluate(() => {
        const results: any[] = []
        document.querySelectorAll('[data-e2e="result-card"], .result-card, [class*="ResultCard"]').forEach(card => {
          const price = card.querySelector('[class*="price"]')?.textContent?.replace(/[^0-9.,]/g,'')
          const dep   = card.querySelector('[class*="departure"]')?.textContent?.trim()
          const op    = card.querySelector('[class*="operator"],[class*="carrier"]')?.textContent?.trim()
          if (price && dep) results.push({ price, dep, op })
        })
        return results
      })
      domTrips.forEach((t: any) => {
        const p = parseFloat(t.price.replace(',','.'))
        if (!isNaN(p) && p > 0) {
          captured.push({ competitor:'omio', departureTime:t.dep, arrivalTime:null, durationMin:null,
            priceEur:p, currency:'EUR', operator:t.op??null, isDirect:true,
            hasPromo:false, promoLabel:null, seatClass:null, availableSeats:null })
        }
      })
    }

    await browser.close()
    return { competitor:'omio', params, trips:captured, crawledAt:new Date(), success:true,
      error: captured.length===0 ? 'No trips — possible bot detection' : null, durationMs:Date.now()-start }

  } catch (err: any) {
    await browser.close()
    return { competitor:'omio', params, trips:[], crawledAt:new Date(), success:false,
      error:err?.message??'Unknown error', durationMs:Date.now()-start }
  }
}

function extractOmioTrips(json: any): TripResult[] {
  const segments = json?.segments ?? json?.data?.segments ?? json?.results ?? []
  if (!Array.isArray(segments)) return []
  return segments
    .filter((s: any) => s.price?.amount ?? s.cheapestPrice ?? s.minPrice)
    .map((s: any) => ({
      competitor:     'omio',
      departureTime:  formatTime(s.departure?.time ?? s.departureTime ?? ''),
      arrivalTime:    formatTime(s.arrival?.time ?? s.arrivalTime ?? ''),
      durationMin:    s.duration ?? null,
      priceEur:       parseFloat(s.price?.amount ?? s.cheapestPrice ?? s.minPrice),
      currency:       s.price?.currency ?? 'EUR',
      operator:       s.carrier?.name ?? s.operator ?? null,
      isDirect:       !(s.transfers > 0),
      hasPromo:       !!(s.discountTag || s.promo),
      promoLabel:     s.discountTag ?? null,
      seatClass:      s.serviceClass ?? null,
      availableSeats: s.seatsAvailable ?? null,
    }))
}

function formatTime(raw: string): string {
  if (!raw) return ''
  if (raw.includes('T')) return new Date(raw).toTimeString().slice(0,5)
  return raw.slice(0,5)
}
