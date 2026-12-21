import { DatabaseSync } from 'node:sqlite'

function formatRelativeTime(isoDate) {
  if (!isoDate) return 'ainda não checado'
  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000)
  )
  if (diffSeconds < 5) return 'agora'
  if (diffSeconds < 60) return `há ${diffSeconds} seg`
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `há ${diffMinutes} min`
  const diffHours = Math.floor(diffMinutes / 60)
  return `há ${diffHours} h`
}

function formatDateTime(isoDate) {
  return new Date(isoDate).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  })
}

export function createDatabase(dbPath = ':memory:', { seed = false } = {}) {
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA foreign_keys = ON;')

  db.exec(`
    CREATE TABLE IF NOT EXISTS monitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      monitor_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      http_code INTEGER NOT NULL,
      latency_ms INTEGER NOT NULL,
      message TEXT NOT NULL,
      checked_at TEXT NOT NULL,
      FOREIGN KEY (monitor_id) REFERENCES monitors(id) ON DELETE CASCADE
    );
  `)

  if (seed) {
    const { total } = db.prepare('SELECT COUNT(*) AS total FROM monitors').get()
    if (total === 0) {
      const now = new Date().toISOString()
      const insert = db.prepare(
        'INSERT INTO monitors (name, url, created_at) VALUES (?, ?, ?)'
      )
      insert.run('GitHub API', 'https://api.github.com', now)
      insert.run('Serviço com Erro 500', 'https://httpstat.us/500', now)
    }
  }

  return db
}

export function getAllMonitors(db) {
  return db.prepare('SELECT id, name, url, created_at FROM monitors ORDER BY id DESC').all()
}

export function findDuplicateMonitor(db, { name, url }) {
  return db
    .prepare(
      'SELECT id FROM monitors WHERE LOWER(name) = LOWER(?) OR LOWER(url) = LOWER(?) LIMIT 1'
    )
    .get(name, url)
}

export function createMonitor(db, { name, url }) {
  const createdAt = new Date().toISOString()
  const result = db
    .prepare('INSERT INTO monitors (name, url, created_at) VALUES (?, ?, ?)')
    .run(name, url, createdAt)

  return {
    id: Number(result.lastInsertRowid),
    name,
    url,
    created_at: createdAt,
  }
}

export function deleteMonitor(db, id) {
  const result = db.prepare('DELETE FROM monitors WHERE id = ?').run(id)
  return result.changes > 0
}

export function recordCheck(db, monitorId, { status, httpCode, latencyMs, message }) {
  const checkedAt = new Date().toISOString()
  db.prepare(
    `INSERT INTO checks (monitor_id, status, http_code, latency_ms, message, checked_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(monitorId, status, httpCode, latencyMs, message, checkedAt)
}

const DEFAULT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000
const DEFAULT_MAX_DOWN_CHECKS = 15

export function cleanOldCardsMonitors(
  db,
  maxAgeMs = DEFAULT_RETENTION_MS,
  maxDownChecks = DEFAULT_MAX_DOWN_CHECKS
) {
  const cutoffIso = new Date(Date.now() - maxAgeMs).toISOString()
  const byAgeResult = db
    .prepare('DELETE FROM checks WHERE checked_at < ?')
    .run(cutoffIso)

  const byCountResult = db
    .prepare(
      `DELETE FROM checks
       WHERE status = 'DOWN'
         AND id NOT IN (
           SELECT id FROM checks
           WHERE status = 'DOWN'
           ORDER BY id DESC
           LIMIT ?
         )`
    )
    .run(maxDownChecks)

  return byAgeResult.changes + byCountResult.changes
}

export function listMonitorsWithStats(db) {
  const monitorsRows = getAllMonitors(db)

  const recentChecksStmt = db.prepare(
    `SELECT status, http_code, latency_ms, checked_at
     FROM checks
     WHERE monitor_id = ?
     ORDER BY id DESC
     LIMIT 10`
  )

  const uptimeStmt = db.prepare(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'UP' THEN 1 ELSE 0 END) AS up_count
     FROM checks
     WHERE monitor_id = ?`
  )

  const monitors = monitorsRows.map((row) => {
    const recent = recentChecksStmt.all(row.id)
    const latest = recent[0]
    const stats = uptimeStmt.get(row.id)
    const uptimePercent =
      stats.total > 0
        ? Number(((stats.up_count / stats.total) * 100).toFixed(1))
        : 100

    return {
      id: row.id,
      name: row.name,
      url: row.url,
      status: latest ? latest.status : 'UP',
      httpCode: latest ? latest.http_code : 0,
      latencyMs: latest ? latest.latency_ms : 0,
      uptimePercent,
      lastCheckedAt: latest ? formatRelativeTime(latest.checked_at) : 'aguardando',
      history: recent.map((c) => c.status).reverse(),
    }
  })

  const incidentRows = db
    .prepare(
      `SELECT c.id, m.name AS monitor_name, m.url, c.http_code, c.message, c.checked_at
       FROM checks c
       JOIN monitors m ON m.id = c.monitor_id
       WHERE c.status = 'DOWN'
       ORDER BY c.id DESC
       LIMIT 15`
    )
    .all()

  const incidents = incidentRows.map((row) => ({
    id: row.id,
    monitorName: row.monitor_name,
    url: row.url,
    httpCode: row.http_code,
    message: row.message,
    timestamp: formatDateTime(row.checked_at),
  }))

  return { monitors, incidents }
}
