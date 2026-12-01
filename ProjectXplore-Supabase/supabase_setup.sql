-- ProjectXplore Supabase setup
-- Run this complete script once in Supabase Dashboard > SQL Editor.
-- Auth users are students by default. An administrator promotes approved faculty.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  usn text unique,
  role text not null default 'student' check (role in ('student','faculty')),
  department text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rvce_email_only check (lower(email) like '%@rvce.edu.in'),
  constraint student_usn_required check (role <> 'student' or nullif(trim(usn),'') is not null)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  domain text,
  department text,
  semester smallint check (semester between 1 and 8),
  academic_year text,
  team_name text,
  members_count integer not null default 1 check (members_count between 1 and 10),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'published' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  member_name text not null,
  member_usn text,
  member_email text,
  is_team_lead boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.technologies (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table if not exists public.project_technologies (
  project_id uuid not null references public.projects(id) on delete cascade,
  technology_id uuid not null references public.technologies(id) on delete restrict,
  primary key (project_id, technology_id)
);

create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  file_name text not null,
  storage_path text not null unique,
  file_type text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  created_at timestamptz not null default now()
);

create index if not exists projects_owner_idx on public.projects(owner_id);
create index if not exists projects_department_idx on public.projects(department);
create index if not exists projects_semester_idx on public.projects(semester);
create index if not exists projects_created_idx on public.projects(created_at desc);
create index if not exists project_members_project_idx on public.project_members(project_id);
create index if not exists project_files_project_idx on public.project_files(project_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists projects_updated_at on public.projects;
create trigger projects_updated_at before update on public.projects for each row execute function public.set_updated_at();

-- Security-definer helper avoids recursive profile RLS checks.
create or replace function public.is_projectxplore_faculty()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'faculty');
$$;
grant execute on function public.is_projectxplore_faculty() to authenticated;

create or replace function public.handle_new_projectxplore_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare user_email text; user_name text; user_usn text;
begin
  user_email := lower(coalesce(new.email,''));
  user_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name','')),'');
  user_usn := nullif(upper(trim(coalesce(new.raw_user_meta_data ->> 'usn',''))),'');
  if user_email not like '%@rvce.edu.in' then raise exception 'Invalid email, enter correct email'; end if;
  if user_name is null or user_usn is null then raise exception 'Student name and USN are required'; end if;
  insert into public.profiles (id,full_name,email,usn,role)
  values (new.id,user_name,user_email,user_usn,'student');
  return new;
end; $$;
drop trigger if exists on_auth_user_created_projectxplore on auth.users;
create trigger on_auth_user_created_projectxplore after insert on auth.users
for each row execute procedure public.handle_new_projectxplore_user();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.technologies enable row level security;
alter table public.project_technologies enable row level security;
alter table public.project_files enable row level security;

-- Profiles: users can read RVCE profiles and update only their own non-role fields.
drop policy if exists "RVCE users read profiles" on public.profiles;
create policy "RVCE users read profiles" on public.profiles for select to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) like '%@rvce.edu.in');
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid() and email = lower(coalesce(auth.jwt()->>'email','')) and (role = 'student' or public.is_projectxplore_faculty()));

-- Projects: students see published projects and their own; faculty see all.
drop policy if exists "Read visible projects" on public.projects;
create policy "Read visible projects" on public.projects for select to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) like '%@rvce.edu.in' and (status='published' or owner_id=auth.uid() or public.is_projectxplore_faculty()));
drop policy if exists "Students create own projects" on public.projects;
create policy "Students create own projects" on public.projects for insert to authenticated
with check (owner_id=auth.uid() and not public.is_projectxplore_faculty());
drop policy if exists "Owner or faculty update projects" on public.projects;
create policy "Owner or faculty update projects" on public.projects for update to authenticated
using (owner_id=auth.uid() or public.is_projectxplore_faculty())
with check (owner_id=auth.uid() or public.is_projectxplore_faculty());
drop policy if exists "Owner or faculty delete projects" on public.projects;
create policy "Owner or faculty delete projects" on public.projects for delete to authenticated
using (owner_id=auth.uid() or public.is_projectxplore_faculty());

-- Team members
 drop policy if exists "Read project members" on public.project_members;
create policy "Read project members" on public.project_members for select to authenticated
using (exists(select 1 from public.projects pr where pr.id=project_id));
drop policy if exists "Project owner manages members" on public.project_members;
create policy "Project owner manages members" on public.project_members for all to authenticated
using (exists(select 1 from public.projects pr where pr.id=project_id and (pr.owner_id=auth.uid() or public.is_projectxplore_faculty())))
with check (exists(select 1 from public.projects pr where pr.id=project_id and (pr.owner_id=auth.uid() or public.is_projectxplore_faculty())));

-- Technology catalogue and mapping
 drop policy if exists "Read technologies" on public.technologies;
create policy "Read technologies" on public.technologies for select to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) like '%@rvce.edu.in');
drop policy if exists "Authenticated add technologies" on public.technologies;
create policy "Authenticated add technologies" on public.technologies for insert to authenticated
with check (lower(coalesce(auth.jwt()->>'email','')) like '%@rvce.edu.in');
drop policy if exists "Read project technology links" on public.project_technologies;
create policy "Read project technology links" on public.project_technologies for select to authenticated
using (exists(select 1 from public.projects pr where pr.id=project_id));
drop policy if exists "Project owner manages technology links" on public.project_technologies;
create policy "Project owner manages technology links" on public.project_technologies for all to authenticated
using (exists(select 1 from public.projects pr where pr.id=project_id and (pr.owner_id=auth.uid() or public.is_projectxplore_faculty())))
with check (exists(select 1 from public.projects pr where pr.id=project_id and (pr.owner_id=auth.uid() or public.is_projectxplore_faculty())));

-- File metadata
 drop policy if exists "Read project file metadata" on public.project_files;
create policy "Read project file metadata" on public.project_files for select to authenticated
using (exists(select 1 from public.projects pr where pr.id=project_id));
drop policy if exists "Project owner manages file metadata" on public.project_files;
create policy "Project owner manages file metadata" on public.project_files for all to authenticated
using (exists(select 1 from public.projects pr where pr.id=project_id and (pr.owner_id=auth.uid() or public.is_projectxplore_faculty())))
with check (uploaded_by=auth.uid() and exists(select 1 from public.projects pr where pr.id=project_id and (pr.owner_id=auth.uid() or public.is_projectxplore_faculty())));

-- Private file bucket. Max 25 MB per file; allowed file formats: PDF, DOC/DOCX, PNG, JPG, WEBP.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('project-files','project-files',false,26214400,array[
'application/pdf','image/png','image/jpeg','image/webp','application/msword',
'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]) on conflict (id) do update set public=false,file_size_limit=26214400,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "RVCE users read project files" on storage.objects;
create policy "RVCE users read project files" on storage.objects for select to authenticated
using (bucket_id='project-files' and lower(coalesce(auth.jwt()->>'email','')) like '%@rvce.edu.in');
drop policy if exists "Upload to own project folder" on storage.objects;
create policy "Upload to own project folder" on storage.objects for insert to authenticated
with check (bucket_id='project-files' and (storage.foldername(name))[1]=auth.uid()::text and lower(coalesce(auth.jwt()->>'email','')) like '%@rvce.edu.in');
drop policy if exists "Update own project files" on storage.objects;
create policy "Update own project files" on storage.objects for update to authenticated
using (bucket_id='project-files' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='project-files' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Delete own project files" on storage.objects;
create policy "Delete own project files" on storage.objects for delete to authenticated
using (bucket_id='project-files' and (storage.foldername(name))[1]=auth.uid()::text);

-- After creating an approved faculty account, run this as the project administrator:
-- update public.profiles set role='faculty' where email='faculty.name@rvce.edu.in';
