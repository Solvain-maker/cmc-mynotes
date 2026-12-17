import { neon } from '@neondatabase/serverless'
import jwt from 'jsonwebtoken'
import { randomBytes } from 'node:crypto'

const DATABASE_CONNECTION = process.env.DATABASE_URL || process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL
const sql = DATABASE_CONNECTION ? neon(DATABASE_CONNECTION) : null
const SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET
const MAX_AGE = 60 * 60 * 24 * 7

let ready = false
async function init() {
  if (ready) return
  await sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`
  await sql`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY, code TEXT UNIQUE NOT NULL, nom TEXT NOT NULL,
    groupe TEXT DEFAULT '', password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'stagiaire',
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE)`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE`
  await sql`CREATE TABLE IF NOT EXISTS modules (
    id SERIAL PRIMARY KEY, nom TEXT UNIQUE NOT NULL, coef DOUBLE PRECISION NOT NULL DEFAULT 1)`
  await sql`CREATE TABLE IF NOT EXISTS notes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    type_exam TEXT NOT NULL DEFAULT 'Contrôle continu',
    note DOUBLE PRECISION NOT NULL, remarque TEXT DEFAULT '', date_exam TEXT DEFAULT '')`
  const admins = await sql`SELECT 1 FROM users WHERE role='admin'`
  if (!admins.length && process.env.ADMIN_INITIAL_PASSWORD) {
    await sql`INSERT INTO users (code,nom,password,role,must_change_password)
      VALUES ('admin','Administration',crypt(${process.env.ADMIN_INITIAL_PASSWORD}, gen_salt('bf', 12)),'admin',TRUE)`
  }
  ready = true
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } })
const cookie = (v, age) =>
  `token=${v}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${age}`

async function getUser(req) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)token=([^;]+)/)
  if (!m) return null
  try {
    const tokenUser = jwt.verify(m[1], SECRET)
    const [user] = await sql`SELECT id, nom, role, must_change_password FROM users WHERE id=${tokenUser.id}`
    if (!user) return null
    return { id: user.id, nom: user.nom, role: user.role, mustChangePassword: Boolean(user.must_change_password) }
  } catch { return null }
}
const num = (v) => Number(String(v ?? '').replace(',', '.'))

export default async (req) => {
  const url = new URL(req.url)
  const origin = req.headers.get('origin')
  const allowedOrigin = origin && (origin === url.origin || origin === process.env.APP_ORIGIN)
  const corsHeaders = allowedOrigin ? {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  } : {}
  const reply = (data, status = 200, headers = {}) => json(data, status, { ...corsHeaders, ...headers })
  if (req.method === 'OPTIONS') {
    if (!allowedOrigin) return reply({ error: 'Origin non autorisée.' }, 403)
    return new Response(null, { status: 204, headers: corsHeaders })
  }
  if (!sql || !SECRET)
    return reply({ error: 'Configuration serveur manquante (DATABASE_URL / JWT_SECRET).' }, 500)
  try {
    await init()
    const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '')
    const method = req.method
    if (method !== 'GET') {
      if (!origin || !allowedOrigin)
        return reply({ error: 'Requête invalide.' }, 403)
    }
    const body = method === 'GET' || method === 'DELETE' ? {} : await req.json().catch(() => ({}))

    if (path === 'login' && method === 'POST') {
      const [row] = await sql`SELECT *, password = crypt(${String(body.password || '')}, password) AS password_valid
        FROM users WHERE code=${String(body.code || '').trim()}`
      if (!row || !row.password_valid)
        return reply({ error: 'Code ou mot de passe incorrect.' }, 401)
      let mustChangePassword = Boolean(row.must_change_password)
      if (!mustChangePassword) {
        const legacyPassword = row.role === 'admin' && row.code === 'admin' ? 'admin123' :
          row.role === 'stagiaire' ? row.code : null
        const [legacy] = legacyPassword
          ? await sql`SELECT password = crypt(${legacyPassword}, password) AS valid FROM users WHERE id=${row.id}`
          : [null]
        if (legacyPassword && legacy?.valid) {
          mustChangePassword = true
          await sql`UPDATE users SET must_change_password=TRUE WHERE id=${row.id}`
        }
      }
      const u = { id: row.id, nom: row.nom, role: row.role, mustChangePassword }
      return reply(u, 200, { 'Set-Cookie': cookie(jwt.sign(u, SECRET, { expiresIn: MAX_AGE }), MAX_AGE) })
    }
    if (path === 'logout' && method === 'POST') return reply({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) })

    const user = await getUser(req)
    if (path === 'me' && method === 'GET') return reply(user)
    if (!user) return reply({ error: 'Non connecté.' }, 401)
    if (user.mustChangePassword && !(path === 'password' && method === 'POST'))
      return reply({ error: 'Changez votre mot de passe temporaire pour continuer.' }, 403)

    if (path === 'password' && method === 'POST') {
      if (!user.mustChangePassword) {
        const [row] = await sql`SELECT password = crypt(${String(body.old || '')}, password) AS valid FROM users WHERE id=${user.id}`
        if (!row || !row.valid) return reply({ error: 'Ancien mot de passe incorrect.' }, 400)
      }
      if (String(body.new || '').length < 10) return reply({ error: '10 caractères minimum.' }, 400)
      if (new TextEncoder().encode(String(body.new)).length > 72) return reply({ error: '72 octets maximum.' }, 400)
      await sql`UPDATE users SET password=crypt(${String(body.new)}, gen_salt('bf', 12)), must_change_password=FALSE WHERE id=${user.id}`
      const updated = { id: user.id, nom: user.nom, role: user.role, mustChangePassword: false }
      return reply({ message: 'Mot de passe modifié.' }, 200, { 'Set-Cookie': cookie(jwt.sign(updated, SECRET, { expiresIn: MAX_AGE }), MAX_AGE) })
    }

    if (path === 'my-notes' && method === 'GET') {
      const [me] = await sql`SELECT code,nom,groupe FROM users WHERE id=${user.id}`
      const notes = await sql`SELECT n.id, n.type_exam, n.note, n.remarque, n.date_exam, m.nom AS module, m.coef
        FROM notes n JOIN modules m ON m.id=n.module_id WHERE n.user_id=${user.id} ORDER BY m.nom, n.date_exam`
      return reply({ me, notes })
    }

    if (!path.startsWith('admin')) return reply({ error: 'Introuvable.' }, 404)
    if (user.role !== 'admin') return reply({ error: 'Accès refusé.' }, 403)
    const parts = path.split('/') // admin, resource, id, action

    if (path === 'admin/data' && method === 'GET') {
      const stag = await sql`SELECT id,code,nom,groupe FROM users WHERE role='stagiaire' ORDER BY groupe, nom`
      const mods = await sql`SELECT * FROM modules ORDER BY nom`
      const notes = await sql`SELECT n.id, n.type_exam, n.note, n.remarque, n.date_exam, u.nom AS stagiaire, m.nom AS module
        FROM notes n JOIN users u ON u.id=n.user_id JOIN modules m ON m.id=n.module_id ORDER BY n.id DESC LIMIT 100`
      return reply({ stag, mods, notes })
    }
    try {
      if (path === 'admin/stagiaires' && method === 'POST') {
        const code = String(body.code || '').trim(), nom = String(body.nom || '').trim()
        if (!code || !nom) return reply({ error: 'Code et nom obligatoires.' }, 400)
        const temporary = randomBytes(9).toString('base64url')
        await sql`INSERT INTO users (code,nom,groupe,password,role,must_change_password)
          VALUES (${code},${nom},${String(body.groupe || '').trim()},crypt(${temporary}, gen_salt('bf', 12)),'stagiaire',TRUE)`
        return reply({ message: 'Compte stagiaire créé. Transmettez ses identifiants en privé.', code, temporaryPassword: temporary })
      }
      if (path === 'admin/modules' && method === 'POST') {
        const nom = String(body.nom || '').trim()
        if (!nom) return reply({ error: 'Nom obligatoire.' }, 400)
        await sql`INSERT INTO modules (nom,coef) VALUES (${nom},${num(body.coef) || 1})`
        return reply({ message: 'Module ajouté.' })
      }
      if (path === 'admin/notes' && method === 'POST') {
        const n = num(body.note)
        if (!Number.isFinite(n) || n < 0 || n > 20) return reply({ error: 'La note doit être entre 0 et 20.' }, 400)
        await sql`INSERT INTO notes (user_id,module_id,type_exam,note,remarque,date_exam)
          VALUES (${Number(body.user_id)},${Number(body.module_id)},${String(body.type_exam || 'Contrôle continu')},${n},${String(body.remarque || '').trim()},${String(body.date_exam || '')})`
        return reply({ message: 'Note enregistrée.' })
      }
      if (parts[1] === 'notes' && parts[2] && method === 'DELETE') {
        await sql`DELETE FROM notes WHERE id=${Number(parts[2])}`
        return reply({ message: 'Note supprimée.' })
      }
      if (parts[1] === 'stagiaires' && parts[2] && method === 'DELETE') {
        await sql`DELETE FROM users WHERE id=${Number(parts[2])} AND role='stagiaire'`
        return reply({ message: 'Stagiaire supprimé.' })
      }
      if (parts[1] === 'stagiaires' && parts[3] === 'reset' && method === 'POST') {
        const [r] = await sql`SELECT code FROM users WHERE id=${Number(parts[2])} AND role='stagiaire'`
        if (!r) return reply({ error: 'Introuvable.' }, 404)
        const temporary = randomBytes(9).toString('base64url')
        await sql`UPDATE users SET password=crypt(${temporary}, gen_salt('bf', 12)), must_change_password=TRUE WHERE id=${Number(parts[2])}`
        return reply({ message: 'Mot de passe réinitialisé. Transmettez les nouveaux identifiants en privé.', code: r.code, temporaryPassword: temporary })
      }
      if (path === 'admin/import' && method === 'POST') {
        // Format : code;module;type;note;remarque;date  (séparateur ; ou ,)
        let ok = 0, ko = 0
        for (const line of String(body.csv || '').split(/\r?\n/)) {
          if (!line.trim()) continue
          const c = line.split(line.includes(';') ? ';' : ',').map((s) => s.trim())
          const n = num(c[3])
          if (c.length < 4 || !Number.isFinite(n) || n < 0 || n > 20) { ko++; continue }
          const [u] = await sql`SELECT id FROM users WHERE code=${c[0]} AND role='stagiaire'`
          const [m] = await sql`SELECT id FROM modules WHERE nom=${c[1]}`
          if (!u || !m) { ko++; continue }
          await sql`INSERT INTO notes (user_id,module_id,type_exam,note,remarque,date_exam)
            VALUES (${u.id},${m.id},${c[2] || 'Contrôle continu'},${n},${c[4] || ''},${c[5] || ''})`
          ok++
        }
        return reply({ message: `Import : ${ok} notes ajoutées, ${ko} lignes ignorées.` })
      }
    } catch (e) {
      if (String(e.message).includes('unique') || e.code === '23505') return reply({ error: 'Ce code / module existe déjà.' }, 409)
      throw e
    }
    return reply({ error: 'Introuvable.' }, 404)
  } catch (e) {
    console.error(e)
    return reply({ error: 'Erreur serveur.' }, 500)
  }
}

export const config = { path: '/api/*' }
