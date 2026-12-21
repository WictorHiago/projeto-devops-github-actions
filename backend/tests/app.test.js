import { describe, expect, jest, test } from '@jest/globals'
import { createApp } from '../src/app.js'
import { cleanupOldMonitors } from '../src/checker.js'
import { createDatabase, createMonitor, findDuplicateMonitor } from '../src/db.js'

function startTestServer(db, checkerFn) {
  const app = createApp(db, { checkerFn })
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const { port } = server.address()
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` })
    })
  })
}

describe('Mini UptimeRobot API', () => {
  test('GET /health retorna 200 e status ok', async () => {
    const db = createDatabase(':memory:')
    const { server, baseUrl } = await startTestServer(db)

    try {
      const res = await fetch(`${baseUrl}/health`)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.status).toBe('ok')
    } finally {
      server.close()
      db.close()
    }
  })

  test('Valida duplicidade de nome e URL conforme regras de negócio', async () => {
    const db = createDatabase(':memory:')
    const mockChecker = jest.fn(async () => ({
      status: 'UP',
      httpCode: 200,
      latencyMs: 35,
      message: 'OK',
    }))
    const { server, baseUrl } = await startTestServer(db, mockChecker)

    try {
      // Cadastro inicial (NOME novo e URL novo) -> sucesso
      const firstRes = await fetch(`${baseUrl}/api/monitors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Google', url: 'https://google.com' }),
      })
      expect(firstRes.status).toBe(201)

      // 1. Mesmo NOME e mesmo URL -> erro 409
      const sameBothRes = await fetch(`${baseUrl}/api/monitors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'google', url: 'https://google.com' }),
      })
      expect(sameBothRes.status).toBe(409)
      expect(await sameBothRes.json()).toEqual({ error: 'Serviço já cadastrado' })

      // 2. NOME diferente e mesmo URL -> erro 409
      const sameUrlRes = await fetch(`${baseUrl}/api/monitors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Buscador', url: 'https://google.com' }),
      })
      expect(sameUrlRes.status).toBe(409)
      expect(await sameUrlRes.json()).toEqual({ error: 'Serviço já cadastrado' })

      // 3. Mesmo NOME e URL diferente -> erro 409
      const sameNameRes = await fetch(`${baseUrl}/api/monitors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Google', url: 'https://youtube.com' }),
      })
      expect(sameNameRes.status).toBe(409)
      expect(await sameNameRes.json()).toEqual({ error: 'Serviço já cadastrado' })

      // 4. NOME novo e URL novo -> sucesso 201
      const newBothRes = await fetch(`${baseUrl}/api/monitors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'YouTube', url: 'https://youtube.com' }),
      })
      expect(newBothRes.status).toBe(201)

      // Garante que apenas os 2 serviços válidos foram cadastrados
      const listRes = await fetch(`${baseUrl}/api/monitors`)
      const listBody = await listRes.json()
      expect(listBody.monitors).toHaveLength(2)
      expect(mockChecker).toHaveBeenCalledTimes(2)
    } finally {
      server.close()
      db.close()
    }
  })

  test('Valida campos obrigatórios e remoção de monitor', async () => {
    const db = createDatabase(':memory:')
    const mockChecker = jest.fn(async () => ({
      status: 'UP',
      httpCode: 200,
      latencyMs: 20,
      message: 'OK',
    }))
    const { server, baseUrl } = await startTestServer(db, mockChecker)

    try {
      const invalidRes = await fetch(`${baseUrl}/api/monitors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Teste', url: 'url-invalida' }),
      })
      expect(invalidRes.status).toBe(400)

      const createRes = await fetch(`${baseUrl}/api/monitors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'GitHub', url: 'https://api.github.com' }),
      })
      const created = await createRes.json()
      expect(findDuplicateMonitor(db, { name: 'GitHub', url: 'https://other.com' })).toBeTruthy()

      const delRes = await fetch(`${baseUrl}/api/monitors/${created.id}`, {
        method: 'DELETE',
      })
      expect(delRes.status).toBe(204)

      const notFoundRes = await fetch(`${baseUrl}/api/monitors/${created.id}`, {
        method: 'DELETE',
      })
      expect(notFoundRes.status).toBe(404)
    } finally {
      server.close()
      db.close()
    }
  })

  test('cleanupOldMonitors remove apenas checagens antigas e preserva monitores', async () => {
    const db = createDatabase(':memory:')

    try {
      const monitor = createMonitor(db, {
        name: 'API Retenção',
        url: 'https://example.com',
      })

      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()
      const now = new Date().toISOString()

      db.prepare(
        `INSERT INTO checks (monitor_id, status, http_code, latency_ms, message, checked_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(monitor.id, 'DOWN', 500, 120, 'Erro antigo', tenDaysAgo)

      db.prepare(
        `INSERT INTO checks (monitor_id, status, http_code, latency_ms, message, checked_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(monitor.id, 'UP', 200, 45, 'OK', now)

      const removed = await cleanupOldMonitors(db, 7 * 24 * 60 * 60 * 1000)
      expect(removed).toBe(1)

      const remainingChecks = db.prepare('SELECT status FROM checks').all()
      expect(remainingChecks).toEqual([{ status: 'UP' }])

      const remainingMonitors = db.prepare('SELECT id FROM monitors').all()
      expect(remainingMonitors).toHaveLength(1)
    } finally {
      db.close()
    }
  })

  test('cleanupOldMonitors mantém apenas os últimos 15 registros DOWN mais recentes', async () => {
    const db = createDatabase(':memory:')

    try {
      const monitor = createMonitor(db, {
        name: 'API Instável',
        url: 'https://example.com',
      })
      const now = new Date().toISOString()

      // Insere 20 falhas recentes e 2 sucessos recentes
      const insertStmt = db.prepare(
        `INSERT INTO checks (monitor_id, status, http_code, latency_ms, message, checked_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )

      for (let i = 1; i <= 20; i += 1) {
        insertStmt.run(monitor.id, 'DOWN', 500, 100, `Falha ${i}`, now)
      }
      insertStmt.run(monitor.id, 'UP', 200, 30, 'OK 1', now)
      insertStmt.run(monitor.id, 'UP', 200, 30, 'OK 2', now)

      const removed = await cleanupOldMonitors(db)
      expect(removed).toBe(5)

      const remainingDown = db
        .prepare("SELECT message FROM checks WHERE status = 'DOWN' ORDER BY id ASC")
        .all()
      expect(remainingDown).toHaveLength(15)
      expect(remainingDown[0].message).toBe('Falha 6')
      expect(remainingDown[14].message).toBe('Falha 20')

      const remainingUp = db
        .prepare("SELECT id FROM checks WHERE status = 'UP'")
        .all()
      expect(remainingUp).toHaveLength(2)
    } finally {
      db.close()
    }
  })
})
