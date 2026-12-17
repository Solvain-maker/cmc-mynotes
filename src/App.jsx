import { useEffect, useState } from 'react'
import { api } from './api.js'
import Login from './Login.jsx'
import Admin from './Admin.jsx'
import Stagiaire from './Stagiaire.jsx'
import PasswordForm from './PasswordForm.jsx'

export default function App() {
  const [user, setUser] = useState(undefined) // undefined = chargement, null = déconnecté

  useEffect(() => {
    api('me').then(setUser).catch(() => setUser(null))
  }, [])

  const logout = async () => {
    await api('logout', 'POST').catch(() => {})
    setUser(null)
  }

  if (user === undefined) return <main className="app-main"><section className="card loading-card" role="status"><span className="loading-mark">CM</span><div><strong>Chargement de votre espace</strong><p>Nous vérifions votre session sécurisée.</p></div></section></main>

  return <>
    <header className="top">
      <a href="/" className="brand" aria-label="CMC-MyNotes, accueil"><span className="brand-mark">CM</span><span className="brand-copy"><strong>CMC-MyNotes</strong><small>Suivi pédagogique</small></span></a>
      {user && <div className="who"><span className="user-avatar">{user.nom?.trim()?.[0]?.toUpperCase() || 'U'}</span><span className="user-name">{user.nom}</span><button className="linkbtn" onClick={logout}>Déconnexion</button></div>}
    </header>
    <main className="app-main">
      {!user ? <Login onLogin={setUser} /> : user.mustChangePassword ? <section className="card password-required"><div className="eyebrow">Sécurité du compte</div><h1>Choisissez votre mot de passe personnel</h1><p className="muted">Votre accès utilise un mot de passe temporaire. Définissez-en un nouveau pour continuer.</p><PasswordForm title="Définir mon mot de passe" requireCurrentPassword={false} onChanged={async () => setUser(await api('me'))} /></section> : user.role === 'admin' ? <Admin /> : <Stagiaire />}
      <footer className="app-footer">CMC-MyNotes <span>·</span> Espace de suivi des résultats</footer>
    </main>
  </>
}
