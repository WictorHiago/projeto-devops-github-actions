import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react'

const INITIAL_MOCK_MONITORS = [
  {
    id: 1,
    name: 'Mock API Local',
    url: 'http://mock-api:80',
    status: 'UP',
    httpCode: 200,
    latencyMs: 14,
    uptimePercent: 99.8,
    lastCheckedAt: 'há 12 seg',
    history: ['UP', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP'],
  },
  {
    id: 2,
    name: 'GitHub API',
    url: 'https://api.github.com',
    status: 'UP',
    httpCode: 200,
    latencyMs: 142,
    uptimePercent: 100,
    lastCheckedAt: 'há 12 seg',
    history: ['UP', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP'],
  },
  {
    id: 3,
    name: 'Serviço com Erro 500',
    url: 'https://httpstat.us/500',
    status: 'DOWN',
    httpCode: 500,
    latencyMs: 318,
    uptimePercent: 72.5,
    lastCheckedAt: 'há 12 seg',
    history: ['UP', 'UP', 'DOWN', 'DOWN', 'UP', 'DOWN', 'DOWN', 'DOWN', 'DOWN', 'DOWN'],
  },
  {
    id: 4,
    name: 'Endpoint Lento (3s)',
    url: 'https://httpstat.us/200?sleep=3000',
    status: 'UP',
    httpCode: 200,
    latencyMs: 3045,
    uptimePercent: 96.2,
    lastCheckedAt: 'há 12 seg',
    history: ['UP', 'UP', 'UP', 'DOWN', 'UP', 'UP', 'UP', 'UP', 'UP', 'UP'],
  },
]

const INITIAL_MOCK_INCIDENTS = [
  {
    id: 101,
    monitorName: 'Serviço com Erro 500',
    url: 'https://httpstat.us/500',
    httpCode: 500,
    message: 'HTTP 500 Internal Server Error',
    timestamp: '20/12/2026 13:54:10',
  },
  {
    id: 102,
    monitorName: 'Endpoint Lento (3s)',
    url: 'https://httpstat.us/200?sleep=3000',
    httpCode: 0,
    message: 'Timeout (> 2500ms)',
    timestamp: '20/12/2026 13:18:42',
  },
]

function StatCard({ label, value, icon: Icon, accent }) {
  const accentMap = {
    slate: {
      card: 'border-slate-200 bg-white hover:border-slate-300',
      label: 'text-slate-500',
      icon: 'text-slate-500',
      value: 'text-slate-900',
    },
    emerald: {
      card: 'border-emerald-200 bg-emerald-50/60 hover:border-emerald-300',
      label: 'text-emerald-700',
      icon: 'text-emerald-600',
      value: 'text-emerald-700',
    },
    rose: {
      card: 'border-rose-200 bg-rose-50/60 hover:border-rose-300',
      label: 'text-rose-700',
      icon: 'text-rose-600',
      value: 'text-rose-700',
    },
    sky: {
      card: 'border-sky-200 bg-sky-50/60 hover:border-sky-300',
      label: 'text-sky-700',
      icon: 'text-sky-600',
      value: 'text-sky-700',
    },
  }

  const theme = accentMap[accent]

  return (
    <div
      className={`rounded-xl border p-4 shadow-xs transition-all duration-200 hover:shadow-sm ${theme.card}`}
    >
      <div className="flex items-center justify-between">
        <span
          className={`text-xs font-semibold uppercase tracking-wider ${theme.label}`}
        >
          {label}
        </span>
        <Icon className={`h-4 w-4 ${theme.icon}`} />
      </div>
      <p className={`mt-2 text-2xl font-bold tracking-tight ${theme.value}`}>
        {value}
      </p>
    </div>
  )
}

export default function App() {
  const [monitors, setMonitors] = useState(INITIAL_MOCK_MONITORS)
  const [incidents, setIncidents] = useState(INITIAL_MOCK_INCIDENTS)
  const [showIncidents, setShowIncidents] = useState(false)
  const [isDemoMode, setIsDemoMode] = useState(true)
  const [isLoading, setIsLoading] = useState(false)

  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [formError, setFormError] = useState('')

  const fetchMonitors = async () => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/monitors')
      if (!response.ok) throw new Error('API indisponível')
      const data = await response.json()
      if (Array.isArray(data.monitors)) {
        setMonitors(data.monitors)
        setIncidents(data.incidents || [])
        setIsDemoMode(false)
      }
    } catch {
      setIsDemoMode(true)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchMonitors()
  }, [])

  const stats = useMemo(() => {
    const total = monitors.length
    const up = monitors.filter((m) => m.status === 'UP').length
    const down = total - up
    const avgLatency =
      total > 0
        ? Math.round(
            monitors.reduce((acc, m) => acc + (m.latencyMs || 0), 0) / total
          )
        : 0

    return { total, up, down, avgLatency }
  }, [monitors])

  const handleAddMonitor = async (e) => {
    e.preventDefault()
    setFormError('')

    const trimmedName = name.trim()
    const trimmedUrl = url.trim()

    if (!trimmedName || !trimmedUrl) {
      setFormError('Preencha o nome e a URL do serviço.')
      return
    }

    if (!/^https?:\/\/.+/i.test(trimmedUrl)) {
      setFormError('A URL precisa começar com http:// ou https://')
      return
    }

    if (!isDemoMode) {
      try {
        const res = await fetch('/api/monitors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmedName, url: trimmedUrl }),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          setFormError(data.error || 'Não foi possível salvar na API.')
          return
        }
        await fetchMonitors()
      } catch {
        setFormError('Não foi possível salvar na API.')
        return
      }
    } else {
      const duplicate = monitors.some(
        (m) =>
          m.name.toLowerCase() === trimmedName.toLowerCase() ||
          m.url.toLowerCase() === trimmedUrl.toLowerCase()
      )
      if (duplicate) {
        setFormError('Serviço já cadastrado')
        return
      }

      const newMonitor = {
        id: Date.now(),
        name: trimmedName,
        url: trimmedUrl,
        status: 'UP',
        httpCode: 200,
        latencyMs: 85,
        uptimePercent: 100,
        lastCheckedAt: 'agora',
        history: ['UP', 'UP', 'UP', 'UP', 'UP'],
      }
      setMonitors((prev) => [newMonitor, ...prev])
    }

    setName('')
    setUrl('')
  }

  const handleDeleteMonitor = async (id) => {
    if (!isDemoMode) {
      try {
        await fetch(`/api/monitors/${id}`, { method: 'DELETE' })
        await fetchMonitors()
        return
      } catch {
        // fallback local
      }
    }
    setMonitors((prev) => prev.filter((m) => m.id !== id))
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Mini UptimeRobot
              </h1>
              <p className="text-xs text-slate-500">
                Monitoramento de disponibilidade e latência
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                isDemoMode
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isDemoMode ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              {isDemoMode ? 'Modo Demo (API offline)' : 'Conectado à API'}
            </span>

            <button
              onClick={fetchMonitors}
              disabled={isLoading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              />
              Atualizar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total de URLs"
            value={stats.total}
            icon={Globe}
            accent="slate"
          />
          <StatCard
            label="Online (UP)"
            value={stats.up}
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="Offline (DOWN)"
            value={stats.down}
            icon={XCircle}
            accent="rose"
          />
          <StatCard
            label="Latência Média"
            value={`${stats.avgLatency} ms`}
            icon={Clock}
            accent="sky"
          />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-800">
            Adicionar novo monitor
          </h2>
          <form
            onSubmit={handleAddMonitor}
            className="mt-3 flex flex-col gap-3 sm:flex-row"
          >
            <input
              id="monitor-name"
              name="name"
              type="text"
              placeholder="Nome (ex: API Produção)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
            <input
              id="monitor-url"
              name="url"
              type="text"
              placeholder="URL (ex: https://api.github.com)"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="flex-[1.5] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99]"
            >
              <Plus className="h-4 w-4" />
              Monitorar
            </button>
          </form>
          {formError && (
            <p className="mt-2 text-xs font-medium text-rose-600">
              {formError}
            </p>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Serviços Monitorados
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {monitors.map((monitor) => {
              const isUp = monitor.status === 'UP'
              return (
                <div
                  key={monitor.id}
                  className={`rounded-xl border p-5 shadow-xs transition-all duration-200 hover:shadow-md ${
                    isUp
                      ? 'border-slate-200 bg-white hover:border-emerald-300'
                      : 'border-rose-200 bg-rose-50/40 hover:border-rose-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="relative flex h-2.5 w-2.5 shrink-0">
                          {isUp && (
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                          )}
                          <span
                            className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                              isUp ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                        </span>
                        <h3 className="truncate text-base font-semibold text-slate-900">
                          {monitor.name}
                        </h3>
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {monitor.url}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-2.5 py-1 text-xs font-bold ${
                          isUp
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-rose-200 bg-rose-100 text-rose-700'
                        }`}
                      >
                        {monitor.status} ({monitor.httpCode || 'ERR'})
                      </span>
                      <button
                        onClick={() => handleDeleteMonitor(monitor.id)}
                        title="Remover monitor"
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Latência:{' '}
                      <strong className="text-slate-800">
                        {monitor.latencyMs} ms
                      </strong>
                    </span>
                    <span>
                      Uptime:{' '}
                      <strong className="text-slate-800">
                        {monitor.uptimePercent}%
                      </strong>
                    </span>
                    <span>Checado {monitor.lastCheckedAt}</span>
                  </div>

                  <div className="mt-3 flex items-center gap-1">
                    {(monitor.history || []).map((tick, idx) => (
                      <div
                        key={idx}
                        title={tick}
                        className={`h-2 flex-1 rounded-sm transition-transform duration-150 hover:scale-y-125 ${
                          tick === 'UP'
                            ? 'bg-emerald-500 hover:bg-emerald-600'
                            : 'bg-rose-500 hover:bg-rose-600'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              Histórico Recente de Quedas ({incidents.length})
            </h2>

            <button
              type="button"
              onClick={() => setShowIncidents((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-100"
            >
              {showIncidents ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Fechar lista
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Abrir lista
                </>
              )}
            </button>
          </div>

          {showIncidents && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              {incidents.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">
                  Nenhuma queda registrada recentemente.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {incidents.map((inc) => (
                    <li
                      key={inc.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm transition-colors hover:bg-slate-50"
                    >
                      <div>
                        <span className="font-medium text-slate-900">
                          {inc.monitorName}
                        </span>{' '}
                        <span className="text-xs text-slate-500">({inc.url})</span>
                        <p className="text-xs font-medium text-rose-600">
                          {inc.message}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400">
                        {inc.timestamp}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
