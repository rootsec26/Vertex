-- App bug reports / feedback — separate from community message reports.
-- Run once in: Supabase Dashboard -> SQL Editor
-- (already applied to the live project via `supabase db query --linked`)

-- ============ TABLE ============

create table if not exists public.app_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('bug', 'account', 'feature', 'other')),
  message text not null check (char_length(btrim(message)) between 3 and 4000),
  screenshot_url text,               -- storage path inside the private app-reports bucket
  context jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists app_reports_user_idx on public.app_reports (user_id, created_at desc);
create index if not exists app_reports_status_idx on public.app_reports (status, created_at desc);

alter table public.app_reports enable row level security;

-- Users can only file reports as themselves.
drop policy if exists app_reports_insert on public.app_reports;
create policy app_reports_insert on public.app_reports
  for insert to authenticated
  with check (user_id = auth.uid());

-- Users read their own reports; platform admins read all.
drop policy if exists app_reports_select on public.app_reports;
create policy app_reports_select on public.app_reports
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.admins a where a.user_id = auth.uid())
  );

-- Only admins update (status workflow).
drop policy if exists app_reports_admin_update on public.app_reports;
create policy app_reports_admin_update on public.app_reports
  for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

grant select, insert on public.app_reports to authenticated;
grant update on public.app_reports to authenticated;

-- ============ STORAGE BUCKET (private) ============

insert into storage.buckets (id, name, public)
values ('app-reports', 'app-reports', false)
on conflict (id) do nothing;

-- Users upload screenshots only under their own uid/ folder.
drop policy if exists app_reports_storage_insert on storage.objects;
create policy app_reports_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'app-reports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Only platform admins can read screenshots (signed URLs).
drop policy if exists app_reports_storage_admin_read on storage.objects;
create policy app_reports_storage_admin_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'app-reports'
    and exists (select 1 from public.admins a where a.user_id = auth.uid())
  );
