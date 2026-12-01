# ProjectXplore – Supabase version

A React + Vite engineering-project repository for RVCE. This package uses **Supabase Auth, Postgres Database, Row Level Security (RLS), and private Supabase Storage**. It does not use Firebase and starts with no demo projects.

## Features
- Student registration with an `@rvce.edu.in` email and USN.
- Student and faculty login. New public registrations are always students; faculty accounts must be approved and promoted by the administrator.
- Project submissions saved in Supabase Postgres.
- Technology tags, team lead/member record, and project metadata.
- Project files uploaded to a private `project-files` Storage bucket (25 MB per file; PDF, DOC, DOCX, PNG, JPG and WEBP).
- Students see their own projects in **My Projects**; faculty can browse published projects.
- Search and filter projects by domain and academic year.
- No sample/demo projects are preloaded.

## 1. Create a Supabase project
1. Open https://supabase.com/ and create a project.
2. Choose a database password and region. Keep the password private.
3. Open **SQL Editor** in your Supabase dashboard.
4. Open the `supabase_setup.sql` file in this ZIP, copy its complete contents, paste into a new SQL query, and click **Run**.
5. In **Authentication → URL Configuration**, set your Site URL to `http://localhost:5173` while developing. Add your deployed website URL later.
6. For easier local testing, you may turn off email confirmation in **Authentication → Providers → Email**. If it remains enabled, students must confirm their RVCE email before logging in.

## 2. Add Supabase keys
1. In Supabase, open **Project Settings → API** (or **API Keys**).
2. Copy the **Project URL** and the public **anon / publishable key**. Never use the `service_role` or secret key in this frontend.
3. In the extracted project folder, duplicate `.env.example` and name the copy `.env`.
4. Fill the values:

```env
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

## 3. Run in VS Code
1. Extract `ProjectXplore-Supabase.zip`.
2. Open the extracted `ProjectXplore-Supabase` folder in VS Code.
3. Open **Terminal → New Terminal**.
4. Run:

```bash
npm install
npm run dev
```

5. Open the local URL printed by Vite (usually `http://localhost:5173`). If that port is occupied, Vite will show another port; use the URL it prints.
6. If you change `.env`, stop and restart the Vite server.

## 4. Faculty account setup
- Public self-registration is intentionally student-only.
- Create the faculty Auth user with `full_name` and `usn` metadata (the signup trigger initially creates a student profile), or have the faculty member register through the student flow and then promote the account. Run this as the project owner in SQL Editor:

```sql
update public.profiles
set role = 'faculty'
where email = 'faculty.name@rvce.edu.in';
```

The faculty member should then log in using **Faculty Login** in the app. Do not make the service-role key available to the browser.

## Notes and limitations
- The SQL creates the schema and security policies; it does not create a Supabase project or configure your keys automatically.
- The current submission form records the team name and team-lead profile. It does not yet provide individual input fields for every teammate.
- Uploaded file download links are signed for one hour when project data is loaded; refresh the page to generate fresh links later.
- The app uses the department choices in the form; users can edit their department in My Profile.
- Use only real RVCE accounts and actual student project submissions. No demo records are inserted.
