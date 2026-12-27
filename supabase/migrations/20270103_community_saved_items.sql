-- Vertex Smart Vault: pinned summaries / important messages per community group.
-- Run once in: Supabase Dashboard -> SQL Editor (or: supabase db query --linked -f ...)

create table if not exists public.community_saved_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.community_groups(id) on delete cascade,
  message_id uuid not null references public.community_messages(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  subject_tag text check (subject_tag is null or char_length(btrim(subject_tag)) between 1 and 80),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint community_saved_items_group_message_key unique (group_id, message_id)
);

create index if not exists community_saved_items_group_created_idx
  on public.community_saved_items (group_id, created_at desc);
create index if not exists community_saved_items_message_idx
  on public.community_saved_items (message_id);
create index if not exists community_saved_items_subject_idx
  on public.community_saved_items (group_id, subject_tag);

alter table public.community_saved_items enable row level security;

-- Group/platform admins and scoped student moderators manage the vault.
create or replace function public.community_can_manage_saved_items(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select public.community_can_moderate(p_group_id, auth.uid())
      or public.community_can_student_moderate(p_group_id, auth.uid());
$$;

-- Members can read their group's vault; staff groups stay staff-only.
drop policy if exists community_saved_items_select on public.community_saved_items;
create policy community_saved_items_select
  on public.community_saved_items
  for select to authenticated
  using (
    public.community_user_is_admin(auth.uid())
    or exists (
      select 1
      from public.community_group_members m
      join public.community_groups g on g.id = m.group_id
      where m.group_id = community_saved_items.group_id
        and m.user_id = auth.uid()
        and not public.community_member_is_banned(m)
        and (
          g.kind is distinct from 'staff'
          or public.community_user_is_staff(auth.uid())
        )
    )
  );

drop policy if exists community_saved_items_insert on public.community_saved_items;
create policy community_saved_items_insert
  on public.community_saved_items
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.community_can_manage_saved_items(group_id)
    and exists (
      select 1
      from public.community_messages msg
      where msg.id = community_saved_items.message_id
        and msg.group_id = community_saved_items.group_id
        and msg.thread_id is null
        and msg.is_deleted = false
    )
  );

drop policy if exists community_saved_items_delete on public.community_saved_items;
create policy community_saved_items_delete
  on public.community_saved_items
  for delete to authenticated
  using (public.community_can_manage_saved_items(group_id));

grant select, insert, delete on public.community_saved_items to authenticated;
grant execute on function public.community_can_manage_saved_items(uuid) to authenticated;

-- Live badge/vault updates for every signed-in client.
alter table public.community_saved_items replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'community_saved_items'
  ) then
    alter publication supabase_realtime add table public.community_saved_items;
  end if;
exception when undefined_object then
  null;
end $$;
