import { useState, useEffect, useCallback } from 'react'

const MY_PLATFORMS = [
  { value: 'traveling',    label: 'Traveling.com' },
  { value: 'bookaway',     label: 'Bookaway.com' },
  { value: 'twelvego',     label: '12Go.asia' },
  { value: 'plataforma10', label: 'Plataforma10.com.ar' },
]

const QUICK_ROUTES = [
  { from: 'Zadar',     to: 'Zagreb' },
  { from: 'Split',     to: 'Dubrovnik' },
  { from: 'Zagreb',    to: 'Rijeka' },
  { from: 'Ljubljana', to: 'Zagreb' },
  { from: 'Munich',    to: 'Vienna' },
]

type Status = 'idle' | 'crawling' | 'done' | 'error'

interface Competitor { trips: any[]; minPrice: number; departures: number; operators: string[]; hasPromo: boolean }
interface Results { snapshotId: string; crawledAt: string; competitors: Record<string, Competitor>; deltas: Record<string, any>; trend: any }
interface AiRec { gap: string; rootCause: string; action: string }
interface TrackedComp { id: string; domain: string; name: string; isActive: boolean }

export default function App() {
  const [platform,    setPlatform]    = useState('traveling')
  const [fromCity,    setFromCity]    = useState('Zadar')
  const [toCity,      setToCity]      = useState('Zagreb')
  const [date,        setDate]        = useState(() => { const d = new Date(); d.setDate(d.getDate()+1); return d.toISOString().split('T')[0] })
  const [status,      setStatus]      = useState<Status>('idle')
  const [results,     setResults]     = useState<Results | null>(null)
  const [aiRec,       setAiRec]       = useState<AiRec | null>(null)
  const [aiLoading,   setAiLoading]   = useState(false)
  const [activeTab,   setActiveTab]   = useState('supply')
  const [comps,       setComps]       = useState<TrackedComp[]>([])
  const [addingComp,  setAddingComp]  = useState(false)
  const [newUrl,      setNewUrl]      = useState('')
  const [compErr,     setCompErr]     = useState('')

  useEffect(() => {
    fetch('/api/competitors').then(r => r.json()).then(setComps).catch(console.error)
  }, [])

  const runCrawl = useCallback(async () => {
    setStatus('crawling'); setResults(null); setAiRec(null)
    try {
      const crawlRes = await fetch('/api/crawl', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromCity, toCity, date }),
      })
      const crawlData = await crawlRes.json()
      if (!crawlRes.ok) throw new Error(crawlData.error)

      const resultsRes = await fetch(`/api/results?from=${encodeURIComponent(fromCity)}&to=${encodeURIComponent(toCity)}&date=${date}&platform=${platform}`)
      setResults(await resultsRes.json())
      setStatus('done')

      setAiLoading(true)
      const aiRes = await fetch('/api/ai-recommend', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId: crawlData.snapshotId, platform }),
      })
      setAiRec(await aiRes.json())
      setAiLoading(false)
    } catch (err: any) {
      console.error(err); setStatus('error')
    }
  }, [fromCity, toCity, date, platform])

  const addCompetitor = async () => {
    setCompErr('')
    try {
      const url    = newUrl.startsWith('http') ? newUrl : 'https://' + newUrl
      const parsed = new URL(url)
      const domain = parsed.hostname.replace(/^www\./, '')
      const res    = await fetch('/api/competitors', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain, name: domain }),
      })
      const comp = await res.json()
      setComps(prev => [...prev.filter(c => c.domain !== domain), comp])
      setNewUrl(''); setAddingComp(false)
    } catch { setCompErr('Please paste a valid URL (e.g. https://directferries.com)') }
  }

  const removeCompetitor = async (domain: string) => {
    await fetch(`/api/competitors?domain=${encodeURIComponent(domain)}`, { method: 'DELETE' })
    setComps(prev => prev.filter(c => c.domain !== domain))
  }

  const ourData   = results?.competitors[platform]
  const allPrices = results ? Object.values(results.competitors).map(c => c.minPrice).filter(p => p > 0) : []
  const marketMin = allPrices.length ? Math.min(...allPrices) : null
  const priceRatio = ourData && marketMin ? (ourData.minPrice / marketMin).toFixed(1) : null

  const s: React.CSSProperties = {}

  return (
    <div style={{ minHeight: '100vh', background: 'var(--sand)' }}>

      {/* TOPBAR */}
      <nav style={{ background:'var(--teal)', padding:'0 32px', height:56, display:'flex', alignItems:'center', gap:24, position:'sticky', top:0, zIndex:100 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ width:28, height:28, background:'var(--pink)', borderRadius:7, display:'flex', alignItems:'center', justifyContent:'center', fontFamily:"'Zilla Slab',serif", fontWeight:700, fontSize:14, color:'var(--teal)' }}>ʕt</div>
          <span style={{ color:'#fff', fontFamily:"'Zilla Slab',serif", fontWeight:700, fontSize:18 }}>travelier</span>
          <span style={{ color:'var(--turq)', fontSize:13 }}>/ CompetitorPulse</span>
        </div>
        <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:6, color:'rgba(255,255,255,0.5)', fontSize:12 }}>
          <span style={{ width:7, height:7, borderRadius:'50%', background:'#4ade80', display:'inline-block' }}></span>
          Live — crawling competitors
        </div>
      </nav>

      <div style={{ maxWidth:960, margin:'0 auto', padding:'28px 24px 60px' }}>

        {/* ROUTE BAR */}
        <div style={{ background:'#fff', borderRadius:'var(--radius)', border:'1px solid var(--border)', padding:'10px 18px', display:'flex', alignItems:'center', gap:12, marginBottom:16, boxShadow:'var(--shadow)' }}>
          <span style={{ color:'var(--text-muted)' }}>📍</span>
          <input value={fromCity} onChange={e => setFromCity(e.target.value)}
            style={{ fontFamily:"'Zilla Slab',serif", fontWeight:600, fontSize:15, color:'var(--teal)', border:'none', outline:'none', background:'transparent', width:120 }} />
          <span style={{ color:'var(--text-muted)' }}>→</span>
          <input value={toCity} onChange={e => setToCity(e.target.value)}
            style={{ fontFamily:"'Zilla Slab',serif", fontWeight:600, fontSize:15, color:'var(--teal)', border:'none', outline:'none', background:'transparent', width:120 }} />
          <span style={{ color:'var(--border)', margin:'0 4px' }}>·</span>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            style={{ fontSize:13, color:'var(--text-mid)', border:'none', outline:'none', background:'transparent' }} />
          <button onClick={runCrawl} disabled={status==='crawling'}
            style={{ marginLeft:'auto', background:'var(--teal)', color:'#fff', border:'none', borderRadius:'var(--radius)', padding:'8px 20px', fontSize:13, fontWeight:600, cursor:'pointer', opacity: status==='crawling' ? 0.6 : 1 }}>
            {status === 'crawling' ? 'Crawling...' : 'Search'}
          </button>
        </div>

        {/* QUICK ROUTES */}
        <div style={{ display:'flex', gap:8, marginBottom:16, flexWrap:'wrap' }}>
          {QUICK_ROUTES.map(r => (
            <button key={r.from+r.to} onClick={() => { setFromCity(r.from); setToCity(r.to) }}
              style={{ padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:600, border:`1px solid ${fromCity===r.from&&toCity===r.to?'var(--teal)':'rgba(0,47,47,0.2)'}`, background: fromCity===r.from&&toCity===r.to?'var(--teal)':'#fff', color: fromCity===r.from&&toCity===r.to?'#fff':'var(--teal)', cursor:'pointer' }}>
              {r.from} → {r.to}
            </button>
          ))}
        </div>

        {/* PLATFORM + COMPETITOR SELECTOR */}
        <div style={{ background:'var(--teal-light)', border:'1px solid rgba(0,47,47,0.15)', borderRadius:'var(--radius)', padding:'14px 18px', marginBottom:20 }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12, flexWrap:'wrap', gap:10 }}>
            <div style={{ display:'flex', alignItems:'center', gap:12 }}>
              <span style={{ fontSize:10, fontWeight:700, color:'var(--teal)', textTransform:'uppercase', letterSpacing:'0.08em' }}>My platform</span>
              <select value={platform} onChange={e => setPlatform(e.target.value)}
                style={{ fontFamily:"'Zilla Slab',serif", fontWeight:600, fontSize:14, color:'var(--teal)', background:'#fff', border:'1px solid rgba(0,47,47,0.2)', borderRadius:7, padding:'6px 12px' }}>
                {MY_PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <span style={{ fontSize:10, fontWeight:700, color:'var(--teal)', textTransform:'uppercase', letterSpacing:'0.08em' }}>Competitors</span>
              <button onClick={() => setAddingComp(!addingComp)}
                style={{ fontSize:12, fontWeight:600, color:'var(--teal)', border:'1px dashed rgba(0,47,47,0.35)', background:'transparent', borderRadius:7, padding:'6px 12px', cursor:'pointer' }}>
                + Add competitor
              </button>
            </div>
          </div>

          <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
            {comps.filter(c => c.isActive).map(c => (
              <div key={c.id} style={{ display:'inline-flex', alignItems:'center', gap:7, padding:'5px 10px', background:'#fff', border:'1px solid rgba(0,47,47,0.15)', borderRadius:7, fontSize:12, fontWeight:600, color:'var(--teal)' }}>
                <span style={{ width:7, height:7, borderRadius:'50%', background:'var(--turq)', display:'inline-block' }}></span>
                {c.name}
                <button onClick={() => removeCompetitor(c.domain)} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', fontSize:14, lineHeight:1, padding:'0 0 0 2px' }}>×</button>
              </div>
            ))}
          </div>

          {addingComp && (
            <div style={{ marginTop:12, display:'flex', gap:8, alignItems:'flex-start' }}>
              <div style={{ flex:1 }}>
                <input value={newUrl} onChange={e => { setNewUrl(e.target.value); setCompErr('') }}
                  onKeyDown={e => e.key==='Enter' && addCompetitor()}
                  placeholder="Paste competitor URL (e.g. https://directferries.com)"
                  style={{ width:'100%', padding:'8px 12px', borderRadius:8, border:'1px solid rgba(0,47,47,0.2)', fontSize:13, color:'var(--teal)', background:'#fff', outline:'none' }} />
                {compErr && <p style={{ color:'var(--danger)', fontSize:11, marginTop:4 }}>{compErr}</p>}
              </div>
              <button onClick={addCompetitor} style={{ background:'var(--teal)', color:'#fff', border:'none', borderRadius:8, padding:'8px 16px', fontSize:12, fontWeight:600, cursor:'pointer' }}>Add</button>
              <button onClick={() => { setAddingComp(false); setCompErr('') }} style={{ background:'#fff', color:'var(--text-muted)', border:'1px solid var(--border)', borderRadius:8, padding:'8px 12px', fontSize:12, cursor:'pointer' }}>Cancel</button>
            </div>
          )}
        </div>

        {/* STATES */}
        {status === 'idle' && <div style={{ textAlign:'center', padding:'80px 0', color:'var(--text-muted)', fontSize:14 }}>Select a route and press Search to start crawling competitors.</div>}
        {status === 'crawling' && <div style={{ textAlign:'center', padding:'80px 0', color:'var(--teal)', fontSize:14 }}>Crawling competitors... this takes 20–60 seconds.</div>}
        {status === 'error' && <div style={{ textAlign:'center', padding:'80px 0', color:'var(--danger)', fontSize:14 }}>Crawl failed. Check server logs and environment variables.</div>}

        {status === 'done' && results && (
          <>
            {/* HOME HERO */}
            <div style={{ background:'var(--teal)', borderRadius:'var(--radius-lg)', padding:'20px 24px', marginBottom:14, position:'relative', overflow:'hidden' }}>
              <div style={{ position:'absolute', right:-20, top:-30, width:180, height:180, background:'rgba(115,192,182,0.1)', borderRadius:'50%' }}></div>
              <p style={{ color:'var(--turq)', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10 }}>Your position on this route</p>
              <p style={{ color:'#fff', fontFamily:"'Zilla Slab',serif", fontSize:22, fontWeight:700, marginBottom:18 }}>
                {MY_PLATFORMS.find(p => p.value === platform)?.label}
              </p>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12 }}>
                {[
                  { val: ourData ? `€${ourData.minPrice.toFixed(2)}` : 'No data', bad: !!(ourData && marketMin && ourData.minPrice > marketMin*1.5), label:'Lowest price', sub: priceRatio ? `${priceRatio}× market min` : '—' },
                  { val: ourData ? `${ourData.departures} / ${Object.values(results.competitors).reduce((s,c)=>s+c.departures,0)}` : '0', bad: !ourData || ourData.departures < 3, label:'Departures', sub:'vs total market' },
                  { val: ourData ? `#${Object.values(results.competitors).sort((a,b)=>a.minPrice-b.minPrice).findIndex(c=>c===ourData)+1} of ${Object.keys(results.competitors).length}` : '—', bad: !!(ourData && marketMin && ourData.minPrice > marketMin*1.5), label:'Price ranking', sub: ourData && marketMin && ourData.minPrice > marketMin*1.5 ? 'Most expensive' : 'Competitive' },
                  { val: comps.filter(c=>c.isActive).length, bad: false, label:'Competitors tracked', sub:'on this route' },
                ].map((m,i) => (
                  <div key={i} style={{ background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:8, padding:12 }}>
                    <div style={{ fontFamily:"'Zilla Slab',serif", fontSize:22, fontWeight:700, color: m.bad?'var(--pink)':'var(--turq)', lineHeight:1 }}>{m.val}</div>
                    <div style={{ color:'rgba(255,255,255,0.5)', fontSize:11, marginTop:4 }}>{m.label}</div>
                    <div style={{ fontSize:11, marginTop:3, color: m.bad?'rgba(238,180,172,0.8)':'rgba(115,192,182,0.8)' }}>{m.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* COMPETITOR CARDS */}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:20 }}>
              {Object.entries(results.competitors).filter(([k])=>k!==platform).map(([key, data]) => {
                const delta = results.deltas[key]
                return (
                  <div key={key} style={{ background:'#fff', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'14px 16px', boxShadow:'var(--shadow)' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:10, fontFamily:"'Zilla Slab',serif", fontWeight:600, fontSize:14, color:'var(--teal)' }}>
                      <span style={{ width:9, height:9, borderRadius:'50%', background:'#4ade80', display:'inline-block' }}></span>
                      {comps.find(c=>c.domain.includes(key))?.name ?? key}
                      <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-muted)', fontFamily:'Raleway,sans-serif', fontWeight:400 }}>
                        {data.trips.length>0?'active':'no data'}
                      </span>
                    </div>
                    <div style={{ display:'flex', gap:18 }}>
                      <div><div style={{ fontFamily:"'Zilla Slab',serif", fontWeight:600, fontSize:16 }}>{data.departures}</div><div style={{ fontSize:11, color:'var(--text-muted)' }}>Departures</div></div>
                      <div><div style={{ fontFamily:"'Zilla Slab',serif", fontWeight:600, fontSize:16 }}>€{data.minPrice.toFixed(2)}</div><div style={{ fontSize:11, color:'var(--text-muted)' }}>From</div></div>
                      {delta?.priceChange!=null && (
                        <div><div style={{ fontFamily:"'Zilla Slab',serif", fontWeight:600, fontSize:16, color: delta.priceChange<0?'var(--warn)':'var(--ok)' }}>{delta.priceChange>0?'+':''}{delta.priceChange}%</div><div style={{ fontSize:11, color:'var(--text-muted)' }}>vs prev crawl</div></div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* AI CARD */}
            <div style={{ background:'var(--teal)', borderRadius:'var(--radius-lg)', padding:'18px 22px', marginBottom:20 }}>
              <p style={{ color:'var(--turq)', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.09em', marginBottom:12 }}>✦ AI recommendation</p>
              {aiLoading ? (
                <p style={{ color:'rgba(255,255,255,0.5)', fontSize:13 }}>Generating analysis...</p>
              ) : aiRec ? (
                <div style={{ display:'flex', flexDirection:'column', gap:8, fontSize:13, lineHeight:1.65, color:'rgba(255,255,255,0.85)' }}>
                  <p><span style={{ color:'var(--pink)', fontWeight:600 }}>Gap: </span>{aiRec.gap}</p>
                  <p><span style={{ color:'var(--pink)', fontWeight:600 }}>Root cause: </span>{aiRec.rootCause}</p>
                  <p><span style={{ color:'var(--pink)', fontWeight:600 }}>Action: </span>{aiRec.action}</p>
                </div>
              ) : <p style={{ color:'rgba(255,255,255,0.4)', fontSize:13 }}>AI analysis will appear after crawl.</p>}
            </div>

            {/* ACTION ITEMS */}
            <div className="sec-title" style={{ marginBottom:0 }}><i className="ti ti-checklist" style={{ fontSize:13 }}></i>Action items</div>
            <div style={{ display:'flex', borderBottom:'2px solid var(--border)', marginBottom:0 }}>
              {(['supply','marketing','cs'] as const).map(tab => (
                <button key={tab} onClick={() => setActiveTab(tab)}
                  style={{ padding:'10px 18px', fontSize:13, fontWeight: activeTab===tab?600:400, color: activeTab===tab?'var(--teal)':'var(--text-muted)', border:'none', borderBottom:`2px solid ${activeTab===tab?'var(--teal)':'transparent'}`, background:'none', cursor:'pointer', marginBottom:-2, textTransform:'capitalize' }}>
                  {tab === 'cs' ? 'Customer support' : tab.charAt(0).toUpperCase()+tab.slice(1)}
                </button>
              ))}
            </div>
            <div style={{ background:'#fff', border:'1px solid var(--border)', borderTop:'none', borderRadius:'0 0 var(--radius-lg) var(--radius-lg)', padding:14, marginBottom:20 }}>
              <p style={{ fontSize:12, color:'var(--text-muted)', fontStyle:'italic' }}>Action items are generated by the AI recommendation engine. Run a crawl to see team-specific priorities for this route.</p>
            </div>

            {/* COMPARISON TABLE */}
            <div className="sec-title" style={{ marginBottom:12 }}><i className="ti ti-table" style={{ fontSize:13 }}></i>Comparison · {Object.values(results.competitors).reduce((s,c)=>s+c.departures,0)} trips · sorted by price</div>
            <div style={{ background:'#fff', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden', boxShadow:'var(--shadow)' }}>
              <table style={{ width:'100%', borderCollapse:'collapse', fontSize:13 }}>
                <thead>
                  <tr style={{ background:'var(--sand)' }}>
                    {['Competitor','Departure','Price','Operator','Signals','On your platform?'].map(h => (
                      <th key={h} style={{ textAlign:'left', padding:'10px 12px', fontSize:10, fontWeight:700, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.06em', borderBottom:'1px solid var(--border)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(results.competitors)
                    .flatMap(([comp, data]) => data.trips.map(t => ({ ...t, compKey: comp })))
                    .sort((a: any, b: any) => a.priceEur - b.priceEur)
                    .map((trip: any, i: number) => {
                      const isOurs = trip.compKey === platform
                      return (
                        <tr key={i} style={{ borderTop:'1px solid var(--border)', background: isOurs ? 'rgba(238,180,172,0.1)' : 'transparent' }}>
                          <td style={{ padding:'9px 12px' }}>
                            <span style={{ padding:'2px 9px', borderRadius:5, fontSize:11, fontWeight:600, background:'rgba(0,47,47,0.07)', color:'var(--teal)' }}>{trip.compKey}</span>
                          </td>
                          <td style={{ padding:'9px 12px', color:'var(--text-mid)' }}>{trip.departureTime || '—'}</td>
                          <td style={{ padding:'9px 12px', fontFamily:"'Zilla Slab',serif", fontWeight:600, color: trip.priceEur<=10?'var(--ok)':trip.priceEur>=50?'var(--danger)':'var(--teal)' }}>€{trip.priceEur.toFixed(2)}</td>
                          <td style={{ padding:'9px 12px', color:'var(--text-mid)', fontSize:12 }}>{trip.operator || '—'}</td>
                          <td style={{ padding:'9px 12px' }}>
                            {trip.hasPromo && <span style={{ fontSize:11, fontWeight:600, padding:'2px 7px', borderRadius:4, background:'var(--info-bg)', color:'var(--info)', border:'1px solid var(--info-bdr)' }}>promo</span>}
                          </td>
                          <td style={{ padding:'9px 12px' }}>
                            {isOurs
                              ? <span style={{ fontSize:11, fontWeight:600, padding:'2px 7px', borderRadius:4, background:'var(--ok-bg)', color:'var(--ok)', border:'1px solid var(--ok-bdr)' }}>✓ your listing</span>
                              : <span style={{ fontSize:11, fontWeight:600, padding:'2px 7px', borderRadius:4, background:'var(--danger-bg)', color:'var(--danger)', border:'1px solid var(--danger-bdr)' }}>missing</span>
                            }
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
