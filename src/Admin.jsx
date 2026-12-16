import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import PasswordForm from './PasswordForm.jsx'

const today = () => new Date().toISOString().slice(0, 10)
const TYPES = ['Contrôle continu', 'Examen de passage', 'Examen de fin de module', 'TP']

export default function Admin() {
  const [data, setData] = useState({ stag: [], mods: [], notes: [] })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [temporaryCredentials, setTemporaryCredentials] = useState(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [note, setNote] = useState({ user_id: '', module_id: '', type_exam: TYPES[0], note: '', date_exam: today(), remarque: '' })
  const [stag, setStag] = useState({ code: '', nom: '', groupe: '' })
  const [mod, setMod] = useState({ nom: '', coef: 1 })
  const fileRef = useRef()

  const load = async () => {
    try { setData(await api('admin/data')); setErr('') }
    catch (e) { setErr(e.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  // Exécute une action, affiche le message, recharge les données
  const run = async (fn, after) => {
    if (busy) return
    setBusy(true)
    setMsg(''); setErr(''); setTemporaryCredentials(null); setCopied(false)
    try {
      const r = await fn()
      setMsg(r.message || '')
      if (r.temporaryPassword) setTemporaryCredentials({ code: r.code || stag.code, password: r.temporaryPassword })
      after?.()
      await load()
    }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }
  const copyCredentials = async () => {
    const text = `Code stagiaire : ${temporaryCredentials.code}\nMot de passe temporaire : ${temporaryCredentials.password}`
    try { await navigator.clipboard.writeText(text); setCopied(true) }
    catch { setErr('Copie impossible. Sélectionnez et copiez les identifiants manuellement.') }
  }
  const set = (setter) => (k) => (e) => setter((s) => ({ ...s, [k]: e.target.value }))
  const n = set(setNote), s = set(setStag), m = set(setMod)

  const importCsv = async (e) => {
    e.preventDefault()
    const f = fileRef.current.files[0]
    if (!f) return
    run(async () => api('admin/import', 'POST', { csv: await f.text() }), () => (fileRef.current.value = ''))
  }

  return (
    <>
      {msg && <div className="ok" role="status">{msg}</div>}
      {err && <div className="err" role="alert">{err}</div>}
      {temporaryCredentials && <section className="credential-reveal" aria-live="polite" aria-labelledby="credential-title">
        <div className="credential-heading"><span className="credential-icon" aria-hidden="true">!</span><div><p className="eyebrow">À transmettre en privé</p><h2 id="credential-title">Mot de passe temporaire</h2></div></div>
        <p>Copiez ces identifiants et transmettez-les au stagiaire. Ce mot de passe ne sera plus affiché après avoir quitté cette page.</p>
        <dl className="credential-values"><div><dt>Code de connexion</dt><dd>{temporaryCredentials.code}</dd></div><div><dt>Mot de passe temporaire</dt><dd className="temporary-password">{temporaryCredentials.password}</dd></div></dl>
        <div className="credential-actions"><button type="button" onClick={copyCredentials}>{copied ? 'Identifiants copiés' : 'Copier les identifiants'}</button><button type="button" className="subtle" onClick={() => setTemporaryCredentials(null)}>Masquer</button></div>
      </section>}

      <section className="page-heading"><div><div className="eyebrow">Administration</div><h1>Tableau de bord</h1><p className="muted">Gérez les résultats et les informations des stagiaires.</p></div><span className="role-badge">Espace administrateur</span></section>
      <section className="metric-grid" aria-label="Résumé"><article className="metric-card"><span>Stagiaires</span><strong>{data.stag.length}</strong><small>comptes actifs</small></article><article className="metric-card"><span>Modules</span><strong>{data.mods.length}</strong><small>au catalogue</small></article><article className="metric-card"><span>Notes récentes</span><strong>{data.notes.length}</strong><small>affichées</small></article></section>

      <div className="card"><h2>➕ Ajouter une note</h2>
        <form className="grid" onSubmit={(e) => { e.preventDefault(); run(() => api('admin/notes', 'POST', note), () => setNote((x) => ({ ...x, note: '', remarque: '' }))) }}>
          <div><label>Stagiaire</label>
            <select value={note.user_id} onChange={n('user_id')} required>
              <option value="" disabled>Choisir…</option>
              {data.stag.map((x) => <option key={x.id} value={x.id}>{x.nom} ({x.code})</option>)}
            </select></div>
          <div><label>Module</label>
            <select value={note.module_id} onChange={n('module_id')} required>
              <option value="" disabled>Choisir…</option>
              {data.mods.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
            </select></div>
          <div><label>Type d'examen</label>
            <select value={note.type_exam} onChange={n('type_exam')}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label>Note /20</label><input value={note.note} onChange={n('note')} required inputMode="decimal" /></div>
          <div><label>Date</label><input type="date" value={note.date_exam} onChange={n('date_exam')} /></div>
          <div style={{ gridColumn: '1/-1' }}><label>Remarque du formateur</label>
            <textarea rows={2} value={note.remarque} onChange={n('remarque')} /></div>
            <div><button disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></div>
        </form></div>

      <div className="card"><h2>👤 Stagiaires et 📘 modules</h2>
        <div className="grid">
          <form className="grid" style={{ gridTemplateColumns: '1fr' }} onSubmit={(e) => { e.preventDefault(); run(() => api('admin/stagiaires', 'POST', stag), () => setStag({ code: '', nom: '', groupe: '' })) }}>
            <div><label>Code (ex. CEF)</label><input value={stag.code} onChange={s('code')} required /></div>
            <div><label>Nom complet</label><input value={stag.nom} onChange={s('nom')} required /></div>
            <div><label>Groupe</label><input value={stag.groupe} onChange={s('groupe')} /></div>
            <div><button disabled={busy}>{busy ? 'Création…' : 'Ajouter le stagiaire'}</button></div>
            <small className="field-hint">Un mot de passe temporaire sera affiché après création ; transmettez-le en privé.</small>
          </form>
          <form className="grid" style={{ gridTemplateColumns: '1fr' }} onSubmit={(e) => { e.preventDefault(); run(() => api('admin/modules', 'POST', mod), () => setMod({ nom: '', coef: 1 })) }}>
            <div><label>Nom du module</label><input value={mod.nom} onChange={m('nom')} required /></div>
            <div><label>Coefficient</label><input type="number" step="0.5" value={mod.coef} onChange={m('coef')} /></div>
            <div><button disabled={busy}>{busy ? 'Création…' : 'Ajouter le module'}</button></div>
          </form>
          <form className="grid" style={{ gridTemplateColumns: '1fr' }} onSubmit={importCsv}>
            <div><label>Import CSV de notes</label><input type="file" ref={fileRef} accept=".csv,.txt" required />
              <span className="small">code;module;type;note;remarque;date</span></div>
            <div><button disabled={busy}>{busy ? 'Importation…' : 'Importer'}</button></div>
          </form>
        </div></div>

      <div className="card"><h2>Liste des stagiaires ({data.stag.length})</h2>
        {loading ? <p className="muted" role="status">Chargement des comptes…</p> : data.stag.length === 0 ? <p className="empty-state">Aucun compte stagiaire pour le moment. Utilisez le formulaire ci-dessus pour en créer un.</p> : <div className="scroll"><table>
          <thead><tr><th>Code</th><th>Nom</th><th>Groupe</th><th></th></tr></thead>
          <tbody>{data.stag.map((x) => (
            <tr key={x.id}><td>{x.code}</td><td>{x.nom}</td><td>{x.groupe}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button className="danger" style={{ background: '#475569' }} disabled={busy} onClick={() => confirm(`Générer un nouveau mot de passe temporaire pour ${x.nom} ?`) && run(() => api(`admin/stagiaires/${x.id}/reset`, 'POST', {}))}>{busy ? 'Patientez…' : 'Réinitialiser'}</button>{' '}
                <button className="danger" disabled={busy} onClick={() => confirm(`Supprimer le compte de ${x.nom} et toutes ses notes ? Cette action est définitive.`) && run(() => api(`admin/stagiaires/${x.id}`, 'DELETE'))}>Supprimer</button>
              </td></tr>
          ))}</tbody>
        </table></div>}
      </div>

      <div className="card"><h2>Dernières notes</h2>
        <div className="scroll"><table>
          <thead><tr><th>Stagiaire</th><th>Module</th><th>Examen</th><th>Note</th><th>Remarque</th><th></th></tr></thead>
          <tbody>{data.notes.map((x) => (
            <tr key={x.id}><td>{x.stagiaire}</td><td>{x.module}</td><td>{x.type_exam}</td><td>{x.note}</td>
              <td className="remark">{x.remarque}</td>
              <td><button className="danger" onClick={() => confirm('Supprimer ?') && run(() => api(`admin/notes/${x.id}`, 'DELETE'))}>✕</button></td></tr>
          ))}</tbody>
        </table></div></div>

      <PasswordForm title="🔒 Mot de passe administrateur" />

    </>
  )
}
