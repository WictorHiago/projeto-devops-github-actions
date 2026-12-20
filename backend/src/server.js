import fs from 'node:fs'
import path from 'node:path'
import cron from 'node-cron'
import { runAllChecks } from './checker.js'
import { createApp } from './app.js'
import { createDatabase } from './db.js'

const PORT = Number(process.env.API_PORT || 3000)
const DB_PATH = process.env.DB_PATH || path.resolve('data/uptime.db')

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })

const db = createDatabase(DB_PATH, { seed: true })
const app = createApp(db)

app.listen(PORT, () => {
  console.log(`Mini UptimeRobot API rodando em http://localhost:${PORT}`)
})

// Executa a primeira rodada imediatamente ao iniciar
runAllChecks(db).catch((err) => {
  console.error('Erro na checagem inicial:', err)
})

// Agenda checagem automática a cada 30 segundos
cron.schedule('*/30 * * * * *', () => {
  runAllChecks(db).catch((err) => {
    console.error('Erro na checagem agendada:', err)
  })
})
