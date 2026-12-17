import { useState } from 'react'
import { api } from './api.js'

export default function PasswordForm({ title = 'Sécurité du compte', onChanged, requireCurrentPassword = true }) {
  const [old, setOld] = useState('')
  const [next, setNext] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault(); setMsg(''); setErr(''); setBusy(true)
    try {
      const result = await api('password', 'POST', { ...(requireCurrentPassword ? { old } : {}), new: next })
      setMsg(result.message); setOld(''); setNext('')
      await onChanged?.()
    } catch (ex) { setErr(ex.message) }
    finally { setBusy(false) }
  }

  return <section className="card password-form">
    <h2>{title}</h2>
    {msg && <div className="ok" role="status">{msg}</div>}
    {err && <div className="err" role="alert">{err}</div>}
    <form className={`grid password-form-grid ${requireCurrentPassword ? 'has-current-password' : 'first-password'}`} onSubmit={submit}>
      {requireCurrentPassword && <div><label htmlFor="old-password">Mot de passe actuel</label><input id="old-password" type="password" autoComplete="current-password" value={old} onChange={e=>setOld(e.target.value)} required /></div>}
      <div><label htmlFor="new-password">Nouveau mot de passe</label><input id="new-password" type="password" autoComplete="new-password" value={next} onChange={e=>setNext(e.target.value)} required minLength={10} aria-describedby="password-hint"/><small id="password-hint" className="field-hint">10 caractères minimum.</small></div>
      <div><button className="primary-button" disabled={busy}>{busy?'Enregistrement…':'Enregistrer le mot de passe'}</button></div>
    </form>
  </section>
}
