import { describe, expect, jest, test } from '@jest/globals'
import { createApp } from '../src/app.js'
import { createDatabase, findDuplicateMonitor } from '../src/db.js'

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
})
