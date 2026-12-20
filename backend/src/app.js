import cors from 'cors'
import express from 'express'
import { checkUrl } from './checker.js'
import {
  createMonitor,
  deleteMonitor,
  findDuplicateMonitor,
  listMonitorsWithStats,
  recordCheck,
} from './db.js'

export function createApp(db, { checkerFn = checkUrl } = {}) {
  const app = express()

  app.use(cors())
  app.use(express.json())

  const healthHandler = (_req, res) => {
    res.status(200).json({
      status: 'ok',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    })
  }

  app.get('/health', healthHandler)
  app.get('/api/health', healthHandler)

  app.get('/api/monitors', (_req, res) => {
    const data = listMonitorsWithStats(db)
    res.json(data)
  })

  app.post('/api/monitors', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : ''

    if (!name || !url) {
      return res.status(400).json({ error: 'Nome e URL são obrigatórios.' })
    }

    if (!/^https?:\/\/.+/i.test(url)) {
      return res
        .status(400)
        .json({ error: 'A URL deve começar com http:// ou https://' })
    }

    const existing = findDuplicateMonitor(db, { name, url })
    if (existing) {
      return res.status(409).json({ error: 'Serviço já cadastrado' })
    }

    const monitor = createMonitor(db, { name, url })
    const initialCheck = await checkerFn(url)
    recordCheck(db, monitor.id, initialCheck)

    return res.status(201).json({
      ...monitor,
      ...initialCheck,
    })
  })

  app.delete('/api/monitors/:id', (req, res) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido.' })
    }

    const removed = deleteMonitor(db, id)
    if (!removed) {
      return res.status(404).json({ error: 'Monitor não encontrado.' })
    }

    return res.status(204).send()
  })

  return app
}
