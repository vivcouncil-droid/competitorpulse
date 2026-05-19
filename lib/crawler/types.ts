export interface CrawlParams {
  fromCity: string
  toCity:   string
  date:     string
}

export interface TripResult {
  competitor:     string
  departureTime:  string
  arrivalTime:    string | null
  durationMin:    number | null
  priceEur:       number
  currency:       string
  operator:       string | null
  isDirect:       boolean
  hasPromo:       boolean
  promoLabel:     string | null
  seatClass:      string | null
  availableSeats: number | null
}

export interface CrawlResult {
  competitor:  string
  params:      CrawlParams
  trips:       TripResult[]
  crawledAt:   Date
  success:     boolean
  error:       string | null
  durationMs:  number
}

export interface SnapshotDelta {
  priceChange:     number | null
  departureChange: number
  newOperators:    string[]
  promoDetected:   boolean
  noDataDays:      number
}
