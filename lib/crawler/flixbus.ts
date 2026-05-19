import { chromium } from 'playwright'
import type { CrawlParams, CrawlResult, TripResult } from './types'

const CITY_IDS: Record<string, string> = {
  'zadar':     '2709',
  'zagreb':    '1',
  'split':     '2708',
  'dubrovnik': '2710',
  'rijeka':    '2711',
  'ljubljana': '2',
  'vienna':    '1',
  'munich':    '88',
  'budapest':  '7',
  'belgrade':  '44',
}

export async function crawlFlixbus(params: CrawlParams): Promise<CrawlResult> {
  const start = Date.now()
  const fromId = CITY_IDS[params.fromCity.toLowerCase()]
  const toId   = CITY_IDS[params.toCity.toLowerCase()]

  if (!fromId || !toId) {
    return { competitor:'flixbus', params, trips:[], crawledAt:new Date(), success:false,
      error:`Unknown city: ${!fromId ? params.fromCity : params.toCity}`, durationMs:Date.now()-start }
  }

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox','--disable-setuid-sandbox','--disable-blink-features=AutomationControlled'],
  })

  try {
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      locale: 'en-GB',
    })
    const page = await context.newPage()
    let apiData: any = null

    page.on('response', async response => {
      if (response.url().includes('/api/v1/search') && response.status() === 200) {
        try { apiData = await response.json() } catch {}
      }
    })

    await page.goto(
      `https://www.flixbus.com/bus/${params.fromCity.toLowerCase()}-${params.toCity.toLowerCase()}?departureCity=${fromId}&arrivalCity=${toId}&departureDate=${params.date}&adult=1`,
      { waitUntil: 'networkidle', timeout: 30000 }
    )
    await page.waitForTimeout(3000)
    await browser.close()

    if (!apiData?.trips?.length) {
      return { competitor:'flixbus', params, trips:[], crawledAt:new Date(), success:true,
        error:'No trips found or API structure changed', durationMs:Date.now()-start }
    }

    const trips: TripResult[] = apiData.trips.map((t: any) => {
      const price    = parseFloat(t.price?.total ?? t.price?.original ?? 0)
      const hasPromo = !!(t.price?.original && t.price?.discount)
      const depTs    = t.departure?.time ? new Date(t.departure.time) : null
      const arrTs    = t.arrival?.time   ? new Date(t.arrival.time)   : null
      return {
        competitor:     'flixbus',
        departureTime:  depTs ? depTs.toTimeString().slice(0,5) : '',
        arrivalTime:    arrTs ? arrTs.toTimeString().slice(0,5) : null,
        durationMin:    depTs && arrTs ? Math.round((arrTs.getTime()-depTs.getTime())/60000) : null,
        priceEur:       price,
        currency:       'EUR',
        operator:       t.operator?.name ?? 'FlixBus',
        isDirect:       t.is_direct ?? true,
        hasPromo,
        promoLabel:     hasPromo ? `Save ${t.price?.discount}%` : null,
        seatClass:      t.product ?? null,
        availableSeats: t.available_seats ?? null,
      }
    })

    return { competitor:'flixbus', params, trips, crawledAt:new Date(), success:true, error:null, durationMs:Date.now()-start }

  } catch (err: any) {
    await browser.close()
    return { competitor:'flixbus', params, trips:[], crawledAt:new Date(), success:false,
      error:err?.message ?? 'Unknown error', durationMs:Date.now()-start }
  }
}
