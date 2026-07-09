'use client'

/**
 * /app/[lang]/admin/page.tsx
 * Panel de administración de licencias Antigravity AI
 * Planes: V1 (pulse) | V2 (void) | V3 (singularity)
 * Funcionalidades: listar, activar, desactivar, eliminar, generar
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

const API_BASE  = process.env.NEXT_PUBLIC_AI_BACKEND_URL || 'http://192.255.201.7'
const PLAN_INFO: Record<string, { label: string; color: string; bg: string; border: string; desc: string }> = {
  V1: { label: 'V1', color: '#a0a0b8', bg: 'rgba(160,160,184,0.08)', border: 'rgba(160,160,184,0.25)',  desc: 'Chat web básico' },
  V2: { label: 'V2', color: '#00f0ff', bg: 'rgba(0,240,255,0.08)',   border: 'rgba(0,240,255,0.25)',    desc: 'Chat web completo' },
  V3: { label: 'V3', color: '#7000ff', bg: 'rgba(112,0,255,0.08)',   border: 'rgba(112,0,255,0.35)',    desc: 'Agente completo + API' },
}

const PLAN_INTERNAL: Record<string, string> = { V1: 'pulse', V2: 'void', V3: 'singularity' }
const PLAN_FROM_INTERNAL: Record<string, string> = { pulse: 'V1', void: 'V2', singularity: 'V3' }

interface LicenseKey {
  id:              string
  key:             string
  plan:            string
  planLabel:       string
  label:           string | null
  tokens_used:     number
  tokens_month:    number
  monthly_limit:   number
  active:          number
  created_at:      string
  last_used_at:    string | null
  last_ip:         string | null
  active_sessions: number
}

export default function AdminPage() {
  const [adminKey,  setAdminKey]  = useState('')
  const [authed,    setAuthed]    = useState(false)
  const [authError, setAuthError] = useState('')
  const [keys,      setKeys]      = useState<LicenseKey[]>([])
  const [stats,     setStats]     = useState<any>(null)
  const [loading,   setLoading]   = useState(false)
  const [genPlan,   setGenPlan]   = useState('V3')
  const [genLabel,  setGenLabel]  = useState('')
  const [generated, setGenerated] = useState<string | null>(null)
  const [filter,    setFilter]    = useState<'all' | 'active' | 'inactive'>('all')
  const [planFilter, setPlanFilter] = useState<'all' | 'V1' | 'V2' | 'V3'>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editKey, setEditKey] = useState('')
  const [editLabel, setEditLabel] = useState('')
  const [editPlan, setEditPlan] = useState('V3')

  const startEdit = (k: LicenseKey) => {
    setEditingId(k.id)
    setEditKey(k.key)
    setEditLabel(k.label || '')
    setEditPlan(PLAN_FROM_INTERNAL[k.plan] || k.plan)
  }

  const saveEdit = async (id: string) => {
    try {
      // 1. Actualizar plan primero
      const planRes = await fetch(`${API_BASE}/api/admin/keys/${id}/change-plan`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ plan: PLAN_INTERNAL[editPlan] || editPlan }),
      })
      const planData = await planRes.json()
      if (!planData.ok) {
        alert(planData.error || 'Error al actualizar el plan')
        return
      }

      // 2. Actualizar key y label
      const res = await fetch(`${API_BASE}/api/admin/keys/${id}/update-key`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ key: editKey, label: editLabel || null }),
      })
      const d = await res.json()
      if (d.ok) {
        setEditingId(null)
        await fetchKeys()
      } else {
        alert(d.error || 'Error al actualizar la key')
      }
    } catch {
      alert('Error de conexión')
    }
  }

  const headers = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${adminKey}`,
  })

  const fetchKeys = useCallback(async () => {
    setLoading(true)
    try {
      const [keysRes, statsRes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/keys`,  { headers: headers() }),
        fetch(`${API_BASE}/api/admin/stats`, { headers: headers() }),
      ])
      if (!keysRes.ok) throw new Error('Auth failed')
      const keysData  = await keysRes.json()
      const statsData = await statsRes.json()
      const enriched = (keysData.keys || []).map((k: any) => ({
        ...k,
        planLabel: PLAN_FROM_INTERNAL[k.plan] || k.plan,
      }))
      setKeys(enriched)
      setStats(statsData.stats)
      setAuthed(true)
      setAuthError('')
    } catch (e: any) {
      setAuthError('Admin key inválida o error de conexión')
      setAuthed(false)
    } finally {
      setLoading(false)
    }
  }, [adminKey])

  const generateKey = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/admin/keys/generate`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ plan: PLAN_INTERNAL[genPlan], label: genLabel || null }),
      })
      const d = await r.json()
      if (d.ok) {
        setGenerated(d.apiKey.key)
        await fetchKeys()
      }
    } catch {}
  }

  const deactivate = async (id: string) => {
    await fetch(`${API_BASE}/api/admin/keys/${id}/deactivate`, { method: 'POST', headers: headers() })
    await fetchKeys()
  }

  const activate = async (id: string) => {
    await fetch(`${API_BASE}/api/admin/keys/${id}/activate`, { method: 'POST', headers: headers() })
    await fetchKeys()
  }

  const deleteKey = async (id: string) => {
    if (!confirm('¿Eliminar esta licencia permanentemente?')) return
    await fetch(`${API_BASE}/api/admin/keys/${id}`, { method: 'DELETE', headers: headers() })
    await fetchKeys()
  }

  const copyKey = (key: string) => navigator.clipboard.writeText(key).catch(() => {})

  const filteredKeys = keys.filter(k => {
    const statusOk = filter === 'all' || (filter === 'active' ? k.active === 1 : k.active === 0)
    const planOk   = planFilter === 'all' || k.planLabel === planFilter
    return statusOk && planOk
  })

  const fmtDate = (d: string | null) => {
    if (!d) return '—'
    return new Date(d + 'Z').toLocaleString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  }

  const fmtTokens = (n: number) => n > 1_000_000 ? `${(n/1_000_000).toFixed(1)}M` : n > 1_000 ? `${(n/1_000).toFixed(1)}K` : n

  // ── Login screen ─────────────────────────────────────
  if (!authed) {
    return (
      <div className="min-h-[calc(100dvh-80px)] bg-[#050505] flex items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          <div className="rounded-2xl border border-[rgba(112,0,255,0.3)] bg-[#0a0a12] p-8 shadow-[0_0_60px_rgba(112,0,255,0.1)]">
            <div className="text-center mb-8">
              <div className="text-4xl mb-3" style={{ filter: 'drop-shadow(0 0 12px #7000ff)' }}>🔐</div>
              <h1 className="text-2xl font-grotesk font-bold bg-gradient-to-r from-[#7000ff] to-[#00f0ff] bg-clip-text text-transparent">
                Admin Panel
              </h1>
              <p className="text-[#666680] text-sm mt-1">Gestión de licencias Antigravity AI</p>
            </div>

            <input
              type="password"
              value={adminKey}
              onChange={e => setAdminKey(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && fetchKeys()}
              placeholder="Admin key..."
              className="w-full bg-[#0d0d18] border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-3 text-sm text-[#f0f0f0] font-mono placeholder:text-[#3a3a52] outline-none focus:border-[rgba(112,0,255,0.5)] transition-all mb-3"
            />

            {authError && (
              <p className="text-red-400 text-xs font-mono mb-3 text-center">{authError}</p>
            )}

            <button
              onClick={fetchKeys}
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#7000ff] to-[#5500cc] text-white font-grotesk font-semibold hover:shadow-[0_0_24px_rgba(112,0,255,0.4)] transition-all disabled:opacity-50"
            >
              {loading ? 'Verificando...' : 'Acceder'}
            </button>
          </div>
        </motion.div>
      </div>
    )
  }

  // ── Dashboard ─────────────────────────────────────────
  return (
    <div className="min-h-[calc(100dvh-80px)] bg-[#050505] px-4 py-6">
      <div className="max-w-6xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-grotesk font-bold text-[#f0f0f0]">Licencias Activas</h1>
            <p className="text-[#666680] text-xs font-mono mt-0.5">Panel de administración · Antigravity AI</p>
          </div>
          <button
            onClick={fetchKeys}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[rgba(0,240,255,0.2)] text-[#00f0ff] text-xs font-mono hover:bg-[rgba(0,240,255,0.05)] transition-all disabled:opacity-40"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
            </svg>
            Actualizar
          </button>
        </div>

        {/* Stats row */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[
              { label: 'Total licencias', value: stats.total_keys,  color: '#a0a0b8' },
              { label: 'Activas',         value: stats.active_keys, color: '#00f0ff' },
              { label: 'V1 activas',      value: stats.v1_active,   color: PLAN_INFO.V1.color },
              { label: 'V2 activas',      value: stats.v2_active,   color: PLAN_INFO.V2.color },
            ].map(s => (
              <div key={s.label} className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[#0a0a12] p-4">
                <div className="text-2xl font-grotesk font-bold" style={{ color: s.color }}>{s.value ?? 0}</div>
                <div className="text-[10px] text-[#666680] font-mono mt-1 uppercase tracking-wider">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* V3 stat separate */}
        {stats && (
          <div className="rounded-xl border border-[rgba(112,0,255,0.2)] bg-[rgba(112,0,255,0.04)] p-4 mb-6 flex items-center justify-between">
            <div>
              <span className="text-[#7000ff] font-grotesk font-bold text-lg">{stats.v3_active ?? 0}</span>
              <span className="text-[#666680] text-xs font-mono ml-2 uppercase tracking-wider">V3 (Agente completo) activas</span>
            </div>
            <span className="text-[10px] text-[#666680] font-mono">Total tokens: {fmtTokens(stats.total_tokens || 0)}</span>
          </div>
        )}

        {/* Generate new key */}
        <div className="rounded-2xl border border-[rgba(0,240,255,0.15)] bg-[#0a0a12] p-5 mb-6">
          <h2 className="text-sm font-grotesk font-semibold text-[#f0f0f0] mb-4">Generar nueva licencia</h2>
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="text-[10px] text-[#666680] font-mono uppercase tracking-wider mb-1.5 block">Plan</label>
              <div className="flex gap-1.5">
                {(['V1','V2','V3'] as const).map(p => (
                  <button
                    key={p}
                    onClick={() => setGenPlan(p)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-all ${
                      genPlan === p
                        ? `border-[${PLAN_INFO[p].border}] bg-[${PLAN_INFO[p].bg}] text-[${PLAN_INFO[p].color}]`
                        : 'border-[rgba(255,255,255,0.06)] text-[#666680] hover:border-[rgba(255,255,255,0.15)]'
                    }`}
                    style={genPlan === p ? { borderColor: PLAN_INFO[p].border, background: PLAN_INFO[p].bg, color: PLAN_INFO[p].color } : {}}
                  >
                    {p} — {PLAN_INFO[p].desc}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="text-[10px] text-[#666680] font-mono uppercase tracking-wider mb-1.5 block">Etiqueta (email / nombre)</label>
              <input
                type="text"
                value={genLabel}
                onChange={e => setGenLabel(e.target.value)}
                placeholder="cliente@email.com"
                className="w-full bg-[#0d0d18] border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-sm text-[#f0f0f0] font-mono placeholder:text-[#3a3a52] outline-none focus:border-[rgba(0,240,255,0.3)] transition-all"
              />
            </div>
            <button
              onClick={generateKey}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00f0ff] to-[#0088aa] text-[#050505] font-grotesk font-semibold text-sm hover:shadow-[0_0_20px_rgba(0,240,255,0.3)] transition-all"
            >
              + Generar
            </button>
          </div>

          <AnimatePresence>
            {generated && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-4 p-4 rounded-xl bg-[rgba(0,240,255,0.05)] border border-[rgba(0,240,255,0.2)]"
              >
                <p className="text-[10px] text-[#00f0ff] font-mono uppercase tracking-wider mb-2">🔑 Key generada — copia y comparte:</p>
                <div className="flex items-center gap-3">
                  <code className="flex-1 text-xs text-[#00f0ff] font-mono break-all bg-[#0a0a18] px-3 py-2 rounded-lg">
                    {generated}
                  </code>
                  <button
                    onClick={() => copyKey(generated)}
                    className="px-3 py-2 rounded-lg border border-[rgba(0,240,255,0.3)] text-[#00f0ff] text-xs font-mono hover:bg-[rgba(0,240,255,0.1)] transition-all whitespace-nowrap"
                  >
                    Copiar
                  </button>
                  <button onClick={() => setGenerated(null)} className="text-[#666680] hover:text-[#f0f0f0] text-lg">✕</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2 mb-4">
          {(['all','active','inactive'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded-lg text-xs font-mono border transition-all ${
                filter === f
                  ? 'border-[rgba(0,240,255,0.3)] text-[#00f0ff] bg-[rgba(0,240,255,0.05)]'
                  : 'border-[rgba(255,255,255,0.06)] text-[#666680] hover:border-[rgba(255,255,255,0.15)]'
              }`}
            >
              {f === 'all' ? 'Todas' : f === 'active' ? 'Activas' : 'Inactivas'}
            </button>
          ))}
          <div className="flex gap-1.5 ml-2">
            {(['all','V1','V2','V3'] as const).map(p => (
              <button
                key={p}
                onClick={() => setPlanFilter(p)}
                className={`px-3 py-1 rounded-lg text-xs font-mono border transition-all ${
                  planFilter === p
                    ? 'border-[rgba(112,0,255,0.4)] text-[#7000ff] bg-[rgba(112,0,255,0.08)]'
                    : 'border-[rgba(255,255,255,0.06)] text-[#666680] hover:border-[rgba(255,255,255,0.15)]'
                }`}
              >
                {p === 'all' ? 'Todos los planes' : p}
              </button>
            ))}
          </div>
          <span className="ml-auto text-[10px] text-[#666680] font-mono self-center">
            {filteredKeys.length} de {keys.length} licencias
          </span>
        </div>

        {/* Keys table */}
        <div className="rounded-2xl border border-[rgba(255,255,255,0.06)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#0d0d18] border-b border-[rgba(255,255,255,0.05)]">
                  {['Plan','Key','Etiqueta','IP','Sesiones','Tokens mes','Últ. uso','Estado','Acciones'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-mono text-[#666680] uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <AnimatePresence>
                  {filteredKeys.map((k, i) => {
                    const p    = PLAN_FROM_INTERNAL[k.plan] || k.plan
                    const info = PLAN_INFO[p] || PLAN_INFO.V1
                    const tokenPct = k.monthly_limit > 0 ? Math.min(100, Math.round((k.tokens_month / k.monthly_limit) * 100)) : 0

                    return (
                      <motion.tr
                        key={k.id}
                        layout
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className={`border-b border-[rgba(255,255,255,0.03)] ${i % 2 === 0 ? 'bg-[#0a0a10]' : 'bg-[#080810]'} hover:bg-[rgba(0,240,255,0.02)] transition-colors`}
                      >
                        {/* Plan */}
                        <td className="px-4 py-3">
                          {editingId === k.id ? (
                            <select
                              value={editPlan}
                              onChange={e => setEditPlan(e.target.value)}
                              className="bg-[#0d0d18] border border-[rgba(255,255,255,0.15)] rounded-lg px-2 py-1 text-xs font-mono text-[#f0f0f0] outline-none"
                            >
                              <option value="V1">V1</option>
                              <option value="V2">V2</option>
                              <option value="V3">V3</option>
                            </select>
                          ) : (
                            <span
                              className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border"
                              style={{ color: info.color, background: info.bg, borderColor: info.border }}
                            >
                              {p}
                            </span>
                          )}
                        </td>
                        {/* Key */}
                        <td className="px-4 py-3">
                          {editingId === k.id ? (
                            <input
                              type="text"
                              value={editKey}
                              onChange={e => setEditKey(e.target.value)}
                              className="bg-[#0d0d18] border border-[rgba(255,255,255,0.15)] rounded-lg px-2 py-1 text-xs font-mono text-[#00f0ff] outline-none focus:border-[rgba(0,240,255,0.4)] w-full max-w-[280px]"
                            />
                          ) : (
                            <code className="text-[#a0a0b8] font-mono">{k.key}</code>
                          )}
                        </td>
                        {/* Label */}
                        <td className="px-4 py-3 text-[#d4d4e8] max-w-[140px] truncate">
                          {editingId === k.id ? (
                            <input
                              type="text"
                              value={editLabel}
                              onChange={e => setEditLabel(e.target.value)}
                              className="bg-[#0d0d18] border border-[rgba(255,255,255,0.15)] rounded-lg px-2 py-1 text-xs font-mono text-[#f0f0f0] outline-none w-full max-w-[120px]"
                              placeholder="Sin etiqueta"
                            />
                          ) : (
                            k.label || '—'
                          )}
                        </td>
                        {/* IP */}
                        <td className="px-4 py-3">
                          {k.last_ip ? (
                            <span className="font-mono text-[#666680]">{k.last_ip}</span>
                          ) : (
                            <span className="text-[#3a3a52]">sin uso</span>
                          )}
                        </td>
                        {/* Sessions */}
                        <td className="px-4 py-3 text-center">
                          <span className={`font-mono ${k.active_sessions > 0 ? 'text-[#00f0ff]' : 'text-[#3a3a52]'}`}>
                            {k.active_sessions}
                          </span>
                        </td>
                        {/* Tokens */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-[#1a1a28] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${tokenPct}%`,
                                  background: tokenPct > 80 ? '#ff4444' : tokenPct > 60 ? '#ffaa00' : '#00f0ff',
                                }}
                              />
                            </div>
                            <span className="text-[#666680] font-mono whitespace-nowrap">
                              {fmtTokens(k.tokens_month)}/{fmtTokens(k.monthly_limit)}
                            </span>
                          </div>
                        </td>
                        {/* Last used */}
                        <td className="px-4 py-3 text-[#666680] font-mono whitespace-nowrap">{fmtDate(k.last_used_at)}</td>
                        {/* Status */}
                        <td className="px-4 py-3">
                          <span className={`flex items-center gap-1.5 text-[10px] font-mono ${k.active ? 'text-[#00f0ff]' : 'text-[#3a3a52]'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${k.active ? 'bg-[#00f0ff] animate-pulse' : 'bg-[#3a3a52]'}`} />
                            {k.active ? 'Activa' : 'Inactiva'}
                          </span>
                        </td>
                        {/* Actions */}
                        <td className="px-4 py-3">
                          {editingId === k.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => saveEdit(k.id)}
                                className="px-2 py-1 rounded-lg border border-[rgba(0,240,255,0.3)] text-[#00f0ff] hover:bg-[rgba(0,240,255,0.1)] transition-all font-mono text-[10px]"
                              >
                                Guardar
                              </button>
                              <button
                                onClick={() => setEditingId(null)}
                                className="px-2 py-1 rounded-lg border border-[rgba(255,255,255,0.1)] text-[#666680] hover:bg-[rgba(255,255,255,0.05)] transition-all font-mono text-[10px]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => startEdit(k)}
                                className="p-1.5 rounded-lg border border-[rgba(255,255,255,0.1)] text-[#a0a0b8] hover:bg-[rgba(255,255,255,0.05)] transition-all text-[10px] font-mono"
                              >
                                Editar
                              </button>
                              {k.active ? (
                                <button
                                  onClick={() => deactivate(k.id)}
                                  title="Desactivar"
                                  className="p-1.5 rounded-lg border border-[rgba(255,160,0,0.25)] text-amber-400 hover:bg-[rgba(255,160,0,0.1)] transition-all text-[10px] font-mono"
                                >
                                  Desact
                                </button>
                              ) : (
                                <button
                                  onClick={() => activate(k.id)}
                                  title="Activar"
                                  className="p-1.5 rounded-lg border border-[rgba(0,240,255,0.25)] text-[#00f0ff] hover:bg-[rgba(0,240,255,0.1)] transition-all text-[10px] font-mono"
                                >
                                  Activar
                                </button>
                              )}
                              <button
                                onClick={() => deleteKey(k.id)}
                                title="Eliminar permanentemente"
                                className="p-1.5 rounded-lg border border-[rgba(255,50,50,0.2)] text-red-400 hover:bg-[rgba(255,50,50,0.1)] transition-all"
                              >
                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
                                </svg>
                              </button>
                            </div>
                          )}
                        </td>
                      </motion.tr>
                    )
                  })}
                </AnimatePresence>
                {filteredKeys.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-[#3a3a52] font-mono text-xs">
                      No hay licencias que coincidan con el filtro
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  )
}
