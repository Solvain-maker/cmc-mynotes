# CMC-MyNotes

CMC-MyNotes lets CMC trainees view grades, module averages, and trainer feedback. The React frontend and Cloudflare Pages Functions use the existing Neon Postgres database so a deploy keeps the current records.

## Cloudflare Pages deployment

1. In Cloudflare, create a Pages project from this GitHub repository. Select `main`, use `npm run build` as the build command, and `dist` as the build output directory.
2. In the Pages project settings, add `DATABASE_URL` and `JWT_SECRET` as runtime secrets for production. Keep using the existing Neon database to retain current accounts and grades. `JWT_SECRET` must be at least 32 characters. The app accepts `SESSION_SECRET` as an alternative.
3. If the database has no administrator, set `ADMIN_INITIAL_PASSWORD` to a unique secret before the first request. The first admin account uses code `admin` and must change that password on first sign-in. Remove the variable after the account exists.
4. Cloudflare Pages detects the API in `functions/api/[[path]].js` and deploys it alongside the React app. Pushes to `main` trigger automatic deployments.

The Wrangler configuration enables Node.js compatibility for Neon, JWT, and crypto. Password hashing uses PostgreSQL `pgcrypto` so it does not exceed Cloudflare Workers Free CPU limits. Keep database credentials in Cloudflare runtime secrets; never add them to GitHub Actions variables or source files.

The API initializes missing tables and adds the temporary-password flag without dropping existing tables or grade records. Existing `admin123` and student-code passwords are forced to change when recognized. New student accounts and password resets receive a random temporary password; share it privately. Users must set a password of at least 10 characters before accessing grades.

The admin tools support creating students and modules, entering grades, importing CSV rows (`code;module;type;note;remark;date`), resetting passwords, and deleting records. Student accounts see their grades, weighted module averages, and trainer remarks.

## Local development

Copy `.env.example` to `.env` and replace the values with private credentials. Install dependencies, then run `netlify dev` for local development. Never commit `.env` or expose database connection strings.

`db/schema.ts` documents the Postgres tables used by the API. `drizzle.config.ts` points schema tooling at the same Neon database URL. The separate GitHub Pages workflow remains available for static frontend previews, but full login functionality requires hosting the Pages Functions API with the frontend on Cloudflare Pages.

## GitHub Pages

The React frontend can be built and published with the workflow in `.github/workflows/deploy-pages.yml`. Before its first successful deployment, configure the repository variable `VITE_API_BASE_URL` with the base URL of the separately hosted API, for example `https://api.example.com/api`. GitHub Pages serves static files only; it does not run the Netlify Function or the database. The API host must allow the Pages origin and credentialed requests before login and grade features will work.
