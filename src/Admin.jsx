import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api.js'
import PasswordForm from './PasswordForm.jsx'

const today = () => new Date().toISOString().slice(0, 10)
const TYPES = ['Contrôle continu', 'Examen de passage', 'Examen de fin de module', 'TP']
const SECTIONS = [
  { id: 'overview', label: "Vue d'ensemble", short: 'Vue d’ensemble' },
  { id: 'trainees', label: 'Stagiaires' },
  { id: 'modules', label: 'Modules' },
  { id: 'grades', label: 'Notes et évaluations', short: 'Notes' },
  { id: 'import', label: 'Importation', short: 'Import' },
  { id: 'settings', label: 'Paramètres' },
]

const parseRows = (text) => text.split(/\r?\n/).map((line) => {
  const separator = line.includes(';') ? ';' : ','
  const fields = []
  let value = '', quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"' && line[i + 1] === '"' && quoted) { value += '"'; i++ }
    else if (char === '"') quoted = !quoted
    else if (char === separator && !quoted) { fields.push(value.trim()); value = '' }
    else value += char
  }
  fields.push(value.trim())
  return fields
}).filter((row) => row.some(Boolean))

function NoteTable({ notes, onDelete, busy = false, compact = false }) {
  if (!notes.length) return <div className="admin-empty"><strong>Aucune note à afficher</strong><span>Les notes ajoutées apparaîtront ici.</span></div>
  return <div className="scroll"><table>
    <thead><tr><th>Stagiaire</th><th>Module</th><th>Évaluation</th>{!compact && <th>Date</th>}<th>Note /20</th><th>Remarque</th>{!compact && <th>Action</th>}</tr></thead>
    <tbody>{notes.map((item) => <tr key={item.id}>
      <td>{item.stagiaire}</td><td>{item.module}</td><td>{item.type_exam}</td>{!compact && <td>{item.date_exam || '—'}</td>}<td><strong>{item.note}</strong></td>
      <td className="remark">{item.remarque || '—'}</td>
      {!compact && <td><button className="icon-action danger" aria-label={`Supprimer la note de ${item.stagiaire}`} disabled={busy} onClick={() => onDelete(item)}>Supprimer</button></td>}
    </tr>)}</tbody>
  </table></div>
}

export default function Admin() {
  const [data, setData] = useState({ stag: [], mods: [], notes: [] })
  const [section, setSection] = useState('overview')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [temporaryCredentials, setTemporaryCredentials] = useState(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [traineeSearch, setTraineeSearch] = useState('')
  const [groupFilter, setGroupFilter] = useState('')
  const [gradeSearch, setGradeSearch] = useState('')
  const [note, setNote] = useState({ user_id: '', module_id: '', type_exam: TYPES[0], note: '', date_exam: today(), remarque: '' })
  const [stag, setStag] = useState({ code: '', nom: '', groupe: '' })
  const [mod, setMod] = useState({ nom: '', coef: 1 })
  const [csvText, setCsvText] = useState('')
  const fileRef = useRef(null)

  const load = async () => {
    try { setData(await api('admin/data')); setErr('') }
    catch (e) { setErr(e.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const run = async (fn, after) => {
    if (busy) return
    setBusy(true); setMsg(''); setErr(''); setTemporaryCredentials(null); setCopied(false)
    try {
      const result = await fn()
      setMsg(result.message || 'Modification enregistrée.')
      if (result.temporaryPassword) setTemporaryCredentials({ code: result.code || stag.code, password: result.temporaryPassword })
      after?.()
      await load()
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const setField = (setter) => (key) => (event) => setter((current) => ({ ...current, [key]: event.target.value }))
  const setNoteField = setField(setNote), setStagField = setField(setStag), setModuleField = setField(setMod)
  const groups = useMemo(() => [...new Set(data.stag.map((item) => item.groupe).filter(Boolean))].sort(), [data.stag])
  const visibleTrainees = useMemo(() => data.stag.filter((item) => {
    const query = traineeSearch.trim().toLocaleLowerCase('fr')
    return (!query || `${item.nom} ${item.code} ${item.groupe}`.toLocaleLowerCase('fr').includes(query)) && (!groupFilter || item.groupe === groupFilter)
  }), [data.stag, traineeSearch, groupFilter])
  const visibleGrades = useMemo(() => data.notes.filter((item) => `${item.stagiaire} ${item.module} ${item.type_exam}`.toLocaleLowerCase('fr').includes(gradeSearch.trim().toLocaleLowerCase('fr'))), [data.notes, gradeSearch])
  const csvRows = useMemo(() => {
    const rows = parseRows(csvText)
    return rows.filter((row, index) => !(index === 0 && row[0]?.toLowerCase() === 'code'))
  }, [csvText])
  const validCsvRows = csvRows.filter((row) => row.length >= 4 && row[0] && row[1] && row[3] !== '' && Number.isFinite(Number(String(row[3]).replace(',', '.'))) && Number(String(row[3]).replace(',', '.')) >= 0 && Number(String(row[3]).replace(',', '.')) <= 20)

  const copyCredentials = async () => {
    const text = `Code stagiaire : ${temporaryCredentials.code}\nMot de passe temporaire : ${temporaryCredentials.password}`
    try { await navigator.clipboard.writeText(text); setCopied(true) }
    catch { setErr('Copie impossible. Sélectionnez et copiez les identifiants manuellement.') }
  }
  const addStudent = (event) => {
    event.preventDefault()
    run(() => api('admin/stagiaires', 'POST', stag), () => setStag({ code: '', nom: '', groupe: '' }))
  }
  const addModule = (event) => {
    event.preventDefault()
    run(() => api('admin/modules', 'POST', mod), () => setMod({ nom: '', coef: 1 }))
  }
  const addGrade = (event) => {
    event.preventDefault()
    run(() => api('admin/notes', 'POST', note), () => setNote((current) => ({ ...current, note: '', remarque: '' })))
  }
  const importCsv = (event) => {
    event.preventDefault()
    const csv = csvRows.map((row) => row.join(';')).join('\n')
    if (!validCsvRows.length) { setErr('Le fichier ne contient aucune ligne valide à importer.'); return }
    run(() => api('admin/import', 'POST', { csv }), () => { setCsvText(''); if (fileRef.current) fileRef.current.value = '' })
  }
  const downloadTemplate = () => {
    const blob = new Blob(['code;module;type;note;remarque;date\n'], { type: 'text/csv;charset=utf-8' })
    const href = URL.createObjectURL(blob)
    const link = document.createElement('a'); link.href = href; link.download = 'modele-import-notes.csv'; link.click()
    URL.revokeObjectURL(href)
  }
  const deleteNote = (item) => confirm(`Supprimer la note de ${item.stagiaire} pour ${item.module} ?`) && run(() => api(`admin/notes/${item.id}`, 'DELETE'))
  const resetTraineePassword = (item) => confirm(`Générer un nouveau mot de passe temporaire pour ${item.nom} ?`) && run(() => api(`admin/stagiaires/${item.id}/reset`, 'POST', {}))
  const deleteTrainee = (item) => confirm(`Supprimer le compte de ${item.nom} et toutes ses notes ? Cette action est définitive.`) && run(() => api(`admin/stagiaires/${item.id}`, 'DELETE'))

  const sectionInfo = {
    overview: ['Vue d’ensemble', 'Les indicateurs et les dernières activités de votre établissement.'],
    trainees: ['Stagiaires', 'Créez les comptes et retrouvez rapidement les membres de chaque groupe.'],
    modules: ['Modules', 'Consultez le catalogue et ajoutez les matières enseignées.'],
    grades: ['Notes et évaluations', 'Saisissez les résultats et retrouvez les notes récentes.'],
    import: ['Importer des notes', 'Préparez un fichier CSV et vérifiez son contenu avant envoi.'],
    settings: ['Paramètres du compte', 'Modifiez les paramètres de sécurité de votre accès administrateur.'],
  }

  if (loading) return <section className="card admin-loading" role="status"><span className="loading-mark">CM</span><div><strong>Chargement du tableau de bord</strong><p className="muted">Récupération des données de l’établissement…</p></div></section>

  return <div className="admin-layout">
    <aside className="admin-sidebar" aria-label="Navigation administration">
      <div className="sidebar-label">ESPACE ADMINISTRATEUR</div>
      <nav className="admin-nav" aria-label="Sections du tableau de bord">
        {SECTIONS.map((item, index) => <button key={item.id} type="button" className={`admin-nav-item ${section === item.id ? 'active' : ''}`} aria-current={section === item.id ? 'page' : undefined} onClick={() => { setSection(item.id); setMsg(''); setErr('') }}>
          <span className="admin-nav-index">{String(index + 1).padStart(2, '0')}</span><span>{item.label}</span>
          {item.id === 'trainees' && <span className="nav-count">{data.stag.length}</span>}
        </button>)}
      </nav>
      <div className="sidebar-note"><strong>CMC-MyNotes</strong><span>Gestion pédagogique sécurisée</span></div>
    </aside>

    <div className="admin-workspace">
      <header className="admin-page-heading"><div><div className="eyebrow">Administration</div><h1>{sectionInfo[section][0]}</h1><p className="muted">{sectionInfo[section][1]}</p></div><span className="role-badge">Espace administrateur</span></header>
      {(msg || err) && <div className={err ? 'err admin-alert' : 'ok admin-alert'} role={err ? 'alert' : 'status'}>{err || msg}</div>}

      {temporaryCredentials && <section className="credential-reveal" aria-live="polite" aria-labelledby="credential-title">
        <div className="credential-heading"><span className="credential-icon" aria-hidden="true">!</span><div><p className="eyebrow">À transmettre en privé</p><h2 id="credential-title">Mot de passe temporaire</h2></div></div>
        <p>Transmettez ces identifiants au stagiaire en privé. Le mot de passe ne sera plus affiché après avoir quitté cette page.</p>
        <dl className="credential-values"><div><dt>Code de connexion</dt><dd>{temporaryCredentials.code}</dd></div><div><dt>Mot de passe temporaire</dt><dd className="temporary-password">{temporaryCredentials.password}</dd></div></dl>
        <div className="credential-actions"><button type="button" onClick={copyCredentials}>{copied ? 'Identifiants copiés' : 'Copier les identifiants'}</button><button type="button" className="subtle" onClick={() => setTemporaryCredentials(null)}>Masquer</button></div>
      </section>}

      {section === 'overview' && <>
        <section className="metric-grid admin-metrics" aria-label="Indicateurs principaux">
          <article className="metric-card"><span>Stagiaires</span><strong>{data.stag.length}</strong><small>comptes inscrits</small></article>
          <article className="metric-card"><span>Modules</span><strong>{data.mods.length}</strong><small>dans le catalogue</small></article>
          <article className="metric-card"><span>Notes récentes</span><strong>{data.notes.length}</strong><small>jusqu’à 100 affichées</small></article>
        </section>
        {(data.stag.length === 0 || data.mods.length === 0) && <section className="admin-onboarding">
          <div><span className="eyebrow">Premiers réglages</span><h2>Configurez votre espace en trois étapes</h2><p>Ajoutez d’abord les modules, créez les comptes stagiaires, puis saisissez leurs évaluations.</p></div>
          <div className="onboarding-actions">{data.mods.length === 0 && <button className="secondary-button" onClick={() => setSection('modules')}>1. Ajouter des modules</button>}{data.stag.length === 0 && <button className="secondary-button" onClick={() => setSection('trainees')}>2. Créer les stagiaires</button>}</div>
        </section>}
        <section className="admin-card quick-actions"><div className="section-heading"><div><span className="eyebrow">Raccourcis</span><h2>Que souhaitez-vous faire ?</h2></div></div><div className="quick-action-grid">
          <button onClick={() => setSection('trainees')}><span className="quick-action-number">01</span><strong>Créer un stagiaire</strong><small>Ajouter un compte et ses informations</small></button>
          <button onClick={() => setSection('modules')}><span className="quick-action-number">02</span><strong>Ajouter un module</strong><small>Compléter le catalogue pédagogique</small></button>
          <button onClick={() => setSection('grades')}><span className="quick-action-number">03</span><strong>Saisir une note</strong><small>Enregistrer un résultat et un retour</small></button>
          <button onClick={() => setSection('import')}><span className="quick-action-number">04</span><strong>Importer un fichier</strong><small>Charger plusieurs notes par CSV</small></button>
        </div></section>
        <section className="admin-card"><div className="section-heading"><div><span className="eyebrow">Suivi pédagogique</span><h2>Dernières notes enregistrées</h2></div><button className="text-action" onClick={() => setSection('grades')}>Voir toutes les notes <span aria-hidden="true">→</span></button></div><NoteTable notes={data.notes.slice(0, 5)} compact /></section>
      </>}

      {section === 'trainees' && <>
        <section className="admin-card"><div className="section-heading"><div><span className="eyebrow">Nouveau compte</span><h2>Ajouter un stagiaire</h2><p>Un code de connexion et un mot de passe temporaire seront créés.</p></div></div>
          <form className="admin-form-grid" onSubmit={addStudent}>
            <div><label htmlFor="trainee-code">Code stagiaire</label><input id="trainee-code" value={stag.code} onChange={setStagField('code')} required placeholder="Ex. C2005" /></div>
            <div><label htmlFor="trainee-name">Nom complet</label><input id="trainee-name" value={stag.nom} onChange={setStagField('nom')} required placeholder="Prénom et nom" /></div>
            <div><label htmlFor="trainee-group">Groupe</label><input id="trainee-group" value={stag.groupe} onChange={setStagField('groupe')} placeholder="Ex. DEV203" /></div>
            <div className="form-action"><button className="primary-button" disabled={busy}>{busy ? 'Création…' : 'Créer le compte'}</button><small>Communiquez le mot de passe temporaire en privé.</small></div>
          </form>
        </section>
        <section className="admin-card"><div className="section-heading"><div><span className="eyebrow">Répertoire</span><h2>Liste des stagiaires <span className="count-pill">{visibleTrainees.length}</span></h2></div></div>
          <div className="table-toolbar"><label className="search-field"><span className="sr-only">Rechercher</span><input value={traineeSearch} onChange={(e) => setTraineeSearch(e.target.value)} placeholder="Rechercher un nom ou un code…" /></label><select aria-label="Filtrer par groupe" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}><option value="">Tous les groupes</option>{groups.map((group) => <option key={group}>{group}</option>)}</select></div>
          {visibleTrainees.length === 0 ? <div className="admin-empty"><strong>{data.stag.length ? 'Aucun résultat' : 'Aucun stagiaire inscrit'}</strong><span>{data.stag.length ? 'Modifiez votre recherche ou le filtre de groupe.' : 'Utilisez le formulaire ci-dessus pour créer le premier compte.'}</span></div> : <div className="scroll"><table><thead><tr><th>Code</th><th>Nom complet</th><th>Groupe</th><th>Actions</th></tr></thead><tbody>{visibleTrainees.map((item) => <tr key={item.id}><td><span className="code-chip">{item.code}</span></td><td><strong className="table-primary">{item.nom}</strong></td><td>{item.groupe || '—'}</td><td><div className="table-actions"><button className="outline-button" disabled={busy} onClick={() => resetTraineePassword(item)}>Réinitialiser l’accès</button><button className="icon-action danger" disabled={busy} onClick={() => deleteTrainee(item)}>Supprimer</button></div></td></tr>)}</tbody></table></div>}
        </section>
      </>}

      {section === 'modules' && <>
        <section className="admin-card"><div className="section-heading"><div><span className="eyebrow">Catalogue pédagogique</span><h2>Ajouter un module</h2><p>Le coefficient sert au calcul des moyennes pondérées.</p></div></div>
          <form className="admin-form-grid module-form" onSubmit={addModule}><div><label htmlFor="module-name">Nom du module</label><input id="module-name" value={mod.nom} onChange={setModuleField('nom')} required placeholder="Ex. Développement web" /></div><div><label htmlFor="module-coef">Coefficient</label><input id="module-coef" type="number" step="0.5" min="0.5" value={mod.coef} onChange={setModuleField('coef')} required /></div><div className="form-action"><button className="primary-button" disabled={busy}>{busy ? 'Ajout…' : 'Ajouter le module'}</button></div></form>
        </section>
        <section className="admin-card"><div className="section-heading"><div><span className="eyebrow">Référentiel</span><h2>Modules disponibles <span className="count-pill">{data.mods.length}</span></h2></div></div>
          {!data.mods.length ? <div className="admin-empty"><strong>Le catalogue est vide</strong><span>Ajoutez les modules enseignés avant de saisir les notes.</span></div> : <div className="module-grid">{data.mods.map((item) => <article className="module-tile" key={item.id}><span className="module-symbol" aria-hidden="true">M</span><div><strong>{item.nom}</strong><small>Coefficient {item.coef}</small></div></article>)}</div>}
        </section>
      </>}

      {section === 'grades' && <>
        <section className="admin-card"><div className="section-heading"><div><span className="eyebrow">Nouvelle évaluation</span><h2>Enregistrer une note</h2><p>Choisissez le stagiaire, le module, puis indiquez le résultat sur 20.</p></div></div>
          {(!data.stag.length || !data.mods.length) ? <div className="admin-empty"><strong>Il manque des éléments pour saisir une note</strong><span>Créez au moins un module et un compte stagiaire avant de continuer.</span><div className="empty-actions">{!data.mods.length && <button className="outline-button" onClick={() => setSection('modules')}>Ajouter un module</button>}{!data.stag.length && <button className="outline-button" onClick={() => setSection('trainees')}>Créer un stagiaire</button>}</div></div> : <form className="admin-form-grid grade-form" onSubmit={addGrade}>
            <div><label htmlFor="grade-trainee">Stagiaire</label><select id="grade-trainee" value={note.user_id} onChange={setNoteField('user_id')} required><option value="" disabled>Choisir un stagiaire</option>{data.stag.map((item) => <option key={item.id} value={item.id}>{item.nom} ({item.code})</option>)}</select></div>
            <div><label htmlFor="grade-module">Module</label><select id="grade-module" value={note.module_id} onChange={setNoteField('module_id')} required><option value="" disabled>Choisir un module</option>{data.mods.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select></div>
            <div><label htmlFor="grade-type">Type d’évaluation</label><select id="grade-type" value={note.type_exam} onChange={setNoteField('type_exam')}>{TYPES.map((type) => <option key={type}>{type}</option>)}</select></div>
            <div><label htmlFor="grade-score">Note sur 20</label><input id="grade-score" value={note.note} onChange={setNoteField('note')} required inputMode="decimal" placeholder="Ex. 14,5" /></div>
            <div><label htmlFor="grade-date">Date de l’évaluation</label><input id="grade-date" type="date" value={note.date_exam} onChange={setNoteField('date_exam')} /></div>
            <div className="full-row"><label htmlFor="grade-remark">Remarque du formateur</label><textarea id="grade-remark" rows={3} value={note.remarque} onChange={setNoteField('remarque')} placeholder="Retour facultatif pour le stagiaire" /></div>
            <div className="full-row form-action"><button className="primary-button" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer la note'}</button></div>
          </form>}
        </section>
        <section className="admin-card"><div className="section-heading"><div><span className="eyebrow">Historique</span><h2>Notes récentes <span className="count-pill">{visibleGrades.length}</span></h2><p>Les 100 dernières notes enregistrées sont disponibles ici.</p></div></div>
          <div className="table-toolbar"><label className="search-field"><span className="sr-only">Rechercher une note</span><input value={gradeSearch} onChange={(e) => setGradeSearch(e.target.value)} placeholder="Rechercher un stagiaire, module…" /></label></div>
          <NoteTable notes={visibleGrades} busy={busy} onDelete={deleteNote} />
        </section>
      </>}

      {section === 'import' && <>
        <section className="admin-card import-intro"><span className="eyebrow">Import en lot</span><h2>Importer les notes depuis un fichier CSV</h2><p>Chaque ligne doit contenir le code du stagiaire, le module, le type d’évaluation, la note, une remarque et une date. Les lignes non reconnues par le serveur seront ignorées.</p><button type="button" className="outline-button" onClick={downloadTemplate}>Télécharger le modèle CSV</button></section>
        <section className="admin-card"><div className="section-heading"><div><span className="eyebrow">Étape 1</span><h2>Choisir un fichier</h2></div></div>
          <form onSubmit={importCsv}><label htmlFor="csv-file">Fichier CSV ou texte</label><input id="csv-file" type="file" ref={fileRef} accept=".csv,.txt,text/csv,text/plain" required onChange={async (event) => { const file = event.target.files?.[0]; setCsvText(file ? await file.text() : ''); setErr(''); setMsg('') }} /><p className="csv-format">Format : <code>code;module;type;note;remarque;date</code> — séparateur point-virgule ou virgule.</p>
            {csvText && <div className="csv-preview"><div className="section-heading"><div><span className="eyebrow">Étape 2</span><h2>Aperçu avant import</h2></div><span className="count-pill">{validCsvRows.length} valide(s) / {csvRows.length} ligne(s)</span></div>{!validCsvRows.length ? <p className="err">Aucune ligne au format attendu. Vérifiez que les notes sont comprises entre 0 et 20.</p> : <div className="scroll"><table><thead><tr><th>Code</th><th>Module</th><th>Évaluation</th><th>Note</th><th>Remarque</th><th>Date</th></tr></thead><tbody>{validCsvRows.slice(0, 5).map((row, index) => <tr key={`${row[0]}-${row[1]}-${index}`}><td>{row[0]}</td><td>{row[1]}</td><td>{row[2] || 'Contrôle continu'}</td><td>{row[3]}</td><td>{row[4] || '—'}</td><td>{row[5] || '—'}</td></tr>)}</tbody></table>{validCsvRows.length > 5 && <p className="small preview-more">Aperçu des 5 premières lignes sur {validCsvRows.length}.</p>}</div>}<button className="primary-button import-submit" disabled={busy || !validCsvRows.length}>{busy ? 'Importation…' : `Importer ${validCsvRows.length} note(s)`}</button></div>}
          </form>
        </section>
      </>}

      {section === 'settings' && <section className="admin-card settings-card"><div className="settings-heading"><span className="settings-icon" aria-hidden="true">S</span><div><span className="eyebrow">Sécurité du compte</span><h2>Changer mon mot de passe</h2><p>Choisissez un mot de passe unique pour protéger votre espace administrateur.</p></div></div><PasswordForm title="Modifier mon mot de passe" /></section>}
    </div>
  </div>
}
