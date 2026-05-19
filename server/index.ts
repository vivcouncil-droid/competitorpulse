import express from 'express'
import cors from 'cors'
import path from 'path'
import { crawlRouter } from './routes/crawl'
import { resultsRouter } from './routes/results'
import { competitorsRouter } from './routes/competitors'
import { aiRouter } from './routes/ai'

const app = express()
const PORT = process.env.PORT || 3001

app.use(cors())
app.use(express.json())

// API routes
app.use('/api/crawl',       crawlRouter)
app.use('/api/results',     resultsRouter)
app.use('/api/competitors', competitorsRouter)
app.use('/api/ai-recommend',aiRouter)

// Serve Vite build in production
if (process.env.NODE_ENV === 'production') {
  const publicDir = path.join(__dirname, '../public')
  app.use(express.static(publicDir))
  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'))
  })
}

app.listen(PORT, () => {
  console.log(`[Server] Running on http://localhost:${PORT}`)
})
