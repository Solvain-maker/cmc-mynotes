# CMC-MyNotes

CMC-MyNotes lets CMC trainees view grades, module averages, and trainer feedback. The React frontend and Netlify Functions use the existing Neon Postgres database so a deploy keeps the current records.

## Netlify deployment

1. Connect this repository to the Netlify project `cmc-notes-react-2026`. Build command: `npm run build`; publish directory: `dist`.
2. Keep `DATABASE_URL` and `JWT_SECRET` configured in the Netlify site's environment variables. `JWT_SECRET` must be at least 32 characters. The app accepts `SESSION_SECRET` as an alternative.
3. If the database has no administrator, set `ADMIN_INITIAL_PASSWORD` to a unique secret before the first request. The first admin account uses code `admin` and must change that password on first sign-in. Remove the variable after the account exists.
4. Deploy from the linked project with `netlify deploy --prod` or push to the connected Git branch.

The API initializes missing tables and adds the temporary-password flag without dropping existing tables or grade records. Existing `admin123` and student-code passwords are forced to change when recognized. New student accounts and password resets receive a random temporary password; share it privately. Users must set a password of at least 10 characters before accessing grades.

The admin tools support creating students and modules, entering grades, importing CSV rows (`code;module;type;note;remark;date`), resetting passwords, and deleting records. Student accounts see their grades, weighted module averages, and trainer remarks.

## Local development

Copy `.env.example` to `.env` and replace the values with private credentials. Install dependencies, then run `netlify dev`. Never commit `.env` or expose database connection strings.

`db/schema.ts` documents the Postgres tables used by the API. `drizzle.config.ts` points schema tooling at the same Neon database URL.

## GitHub Pages

The React frontend can be built and published with the workflow in `.github/workflows/deploy-pages.yml`. Before its first successful deployment, configure the repository variable `VITE_API_BASE_URL` with the base URL of the separately hosted API, for example `https://api.example.com/api`. GitHub Pages serves static files only; it does not run the Netlify Function or the database. The API host must allow the Pages origin and credentialed requests before login and grade features will work.
