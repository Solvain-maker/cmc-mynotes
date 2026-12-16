const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

export async function api(path, method = 'GET', body) {
  const res = await fetch(`${apiBase}/${String(path).replace(/^\/+/, '')}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Erreur')
  return data
}
