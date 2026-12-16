import { useState } from 'react'
import { api } from './api.js'

export default function Login({ onLogin }) {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    const form = new FormData(e.currentTarget)
    try { onLogin(await api('login', 'POST', { code: form.get('code'), password: form.get('password') })) }
    catch (ex) { setErr(ex.message) }
    finally { setBusy(false) }
  }

  return <div className="login-layout">
    <section className="login-intro"><div className="eyebrow">Votre espace de formation</div><h1>Vos résultats, en toute clarté.</h1><p>Consultez vos notes par module et retrouvez les retours de vos formateurs au même endroit.</p><div className="login-benefits"><div><span>01</span><strong>Résultats organisés par module</strong></div><div><span>02</span><strong>Remarques de vos formateurs</strong></div><div><span>03</span><strong>Progression et moyennes</strong></div></div></section>
    <form className="card login-card" onSubmit={submit}>
      <div className="login-icon">CM</div><div className="eyebrow">Bienvenue</div><h2>Connexion</h2><p className="muted">Utilisez les identifiants fournis par votre établissement.</p>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="field"><label htmlFor="login-code">Code stagiaire</label><input id="login-code" name="code" autoComplete="username" required autoFocus placeholder="Ex. CEF001"/></div>
      <div className="field"><label htmlFor="login-password">Mot de passe</label><input id="login-password" name="password" type="password" autoComplete="current-password" required placeholder="Votre mot de passe"/></div>
      <button className="primary-button" disabled={busy}>{busy?'Connexion…':'Se connecter'}<span aria-hidden="true">→</span></button><p className="login-help">Besoin d’aide ? Contactez l’administration de votre centre.</p>
    </form>
  </div>
}
