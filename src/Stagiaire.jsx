import { useEffect, useMemo, useState } from 'react'
import { api } from './api.js'
import PasswordForm from './PasswordForm.jsx'

const cls = (v) => (v >= 14 ? 'good' : v >= 10 ? 'mid' : 'bad')
const color = (v) => (v >= 14 ? '#16a34a' : v >= 10 ? '#f59e0b' : '#dc2626')

export default function Stagiaire() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try { setData(await api('my-notes')); setErr('') }
    catch (e) { setErr(e.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const { mods, gen, best, worst } = useMemo(() => {
    if (!data) return {}
    const by = {}
    for (const n of data.notes) (by[n.module] ??= { coef: n.coef, rows: [] }).rows.push(n)
    const mods = Object.entries(by).map(([nom, d]) => ({
      nom, coef: d.coef, rows: d.rows, moy: d.rows.reduce((s, r) => s + r.note, 0) / d.rows.length,
    }))
    const sumC = mods.reduce((s, m) => s + m.coef, 0)
    const gen = sumC ? mods.reduce((s, m) => s + m.moy * m.coef, 0) / sumC : null
    const sorted = [...mods].sort((a, b) => b.moy - a.moy)
    return { mods, gen, best: sorted[0], worst: sorted[sorted.length - 1] }
  }, [data])

  if (loading && !data) return <section className="card loading-card" role="status"><span className="loading-mark">CM</span><div><strong>Chargement de vos résultats</strong><p>Nous préparons votre espace de suivi.</p></div></section>
  if (err && !data) return <section className="card error-card"><div className="eyebrow">Espace stagiaire</div><h1>Vos résultats sont momentanément indisponibles</h1><p className="muted">{err}</p><button type="button" onClick={load}>Réessayer</button></section>
  if (!data) return null
  const { me } = data

  return (
    <>
      <section className="page-heading"><div><div className="eyebrow">Espace stagiaire</div><h1>Bonjour, {me.nom}</h1><p className="muted">Code : {me.code}{me.groupe ? ` · Groupe : ${me.groupe}` : ''}</p></div><span className="role-badge">Mes résultats</span></section>
      <div className="card">
        <h2>Votre progression</h2>
        {gen !== null ? (
          <div className="stats">
            <div className="stat"><b className={cls(gen)}>{gen.toFixed(2)}</b>Moyenne générale /20</div>
            <div className="stat"><b>{mods.length}</b>Modules notés</div>
            <div className="stat"><b>{best.nom}</b>Meilleur module ({best.moy.toFixed(2)})</div>
            <div className="stat"><b>{worst.nom}</b>À améliorer ({worst.moy.toFixed(2)})</div>
          </div>
        ) : <p>Aucune note publiée pour le moment.</p>}
      </div>

      {mods.map((m) => (
        <div className="card" key={m.nom}>
          <h2>{m.nom} <span className="small">· coef {m.coef} · moyenne{' '}
            <span className={cls(m.moy)}>{m.moy.toFixed(2)}/20</span></span></h2>
          <div className="bar" style={{ marginBottom: 12 }}>
            <i style={{ width: `${Math.min(100, m.moy * 5)}%`, background: color(m.moy) }} />
          </div>
          <div className="scroll"><table>
            <thead><tr><th>Examen</th><th>Date</th><th>Note</th><th>Remarque du formateur</th></tr></thead>
            <tbody>{m.rows.map((r) => (
              <tr key={r.id}>
                <td>{r.type_exam}</td><td>{r.date_exam}</td>
                <td className={cls(r.note)}>{r.note}/20</td>
                <td className="remark">{r.remarque || '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      ))}

      <PasswordForm />
    </>
  )
}
