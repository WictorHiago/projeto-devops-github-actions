import { cleanOldCardsMonitors, getAllMonitors, recordCheck } from './db.js'

export async function checkUrl(url, timeoutMs = 5000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const start = performance.now()

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mini-UptimeRobot/1.0',
      },
    })

    const latencyMs = Math.round(performance.now() - start)
    const isUp = response.status >= 200 && response.status < 400

    return {
      status: isUp ? 'UP' : 'DOWN',
      httpCode: response.status,
      latencyMs,
      message: isUp ? 'OK' : `HTTP ${response.status} ${response.statusText || ''}`.trim(),
    }
  } catch (error) {
    const latencyMs = Math.round(performance.now() - start)
    const isTimeout = error.name === 'AbortError'

    return {
      status: 'DOWN',
      httpCode: 0,
      latencyMs,
      message: isTimeout
        ? `Timeout (> ${timeoutMs}ms)`
        : error.message || 'Erro de conexão',
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function runAllChecks(db, timeoutMs = 5000) {
  const monitors = getAllMonitors(db)
  await Promise.allSettled(
    monitors.map(async (monitor) => {
      const result = await checkUrl(monitor.url, timeoutMs)
      recordCheck(db, monitor.id, result)
    })
  )
}

export async function cleanupOldMonitors(db, maxAgeMs, maxDownChecks) {
  const removed = cleanOldCardsMonitors(db, maxAgeMs, maxDownChecks)
  if (removed > 0) {
    console.log(`Limpeza periódica: ${removed} checagem(ns) antiga(s) removida(s).`)
  }
  return removed
}