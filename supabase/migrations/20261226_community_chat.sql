-- Vertex community chat: groups + messages + mutes + reports
-- Run once in: Supabase Dashboard -> SQL Editor
-- Safe to re-run (idempotent where possible).

-- ============ TABLES ============

create table if not exists public.community_groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  kind text not null check (kind in ('official','general','grade')),
  grade_label text,
  read_only boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.community_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.community_groups(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  reply_to uuid references public.community_messages(id) on delete set null,
  reactions jsonb not null default '{}'::jsonb,   -- { "❤️": ["uuid", ...], ... }
  pinned boolean not null default false,
  pinned_by uuid references auth.users(id),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists community_messages_group_created_idx
  on public.community_messages (group_id, created_at desc);

create table if not exists public.community_mutes (
  group_id uuid not null references public.community_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  until timestamptz not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.community_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.community_messages(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);

-- ============ RLS ============

alter table public.community_groups enable row level security;
alter table public.community_messages enable row level security;
alter table public.community_mutes enable row level security;
alter table public.community_reports enable row level security;

-- Anyone signed in can read groups.
drop policy if exists cg_select on public.community_groups;
create policy cg_select on public.community_groups
  for select to authenticated using (true);

-- Only platform admins manage groups.
drop policy if exists cg_admin_write on public.community_groups;
create policy cg_admin_write on public.community_groups
  for all to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- Members can read messages (deleted ones are filtered client-side).
drop policy if exists cm_select on public.community_messages;
create policy cm_select on public.community_messages
  for select to authenticated using (true);

-- Members can post: not muted, and read_only groups are for admins only.
drop policy if exists cm_insert on public.community_messages;
create policy cm_insert on public.community_messages
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.community_groups g where g.id = group_id)
    and not exists (
      select 1 from public.community_mutes m
      where m.group_id = community_messages.group_id
        and m.user_id = auth.uid()
        and m.until > now()
    )
    and (
      not exists (
        select 1 from public.community_groups g
        where g.id = community_messages.group_id and g.read_only
      )
      or exists (select 1 from public.admins a where a.user_id = auth.uid())
    )
  );

-- Direct updates are admin-only (reactions go through the RPC below).
drop policy if exists cm_admin_update on public.community_messages;
create policy cm_admin_update on public.community_messages
  for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- Reports: any member can file one (once per message), admins can read them.
drop policy if exists cr_insert on public.community_reports;
create policy cr_insert on public.community_reports
  for insert to authenticated
  with check (reporter_id = auth.uid());

drop policy if exists cr_admin_select on public.community_reports;
create policy cr_admin_select on public.community_reports
  for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- community_mutes: no direct policies -> RPC only.

-- ============ GRANTS ============

grant select on public.community_groups to authenticated;
grant insert, update, delete on public.community_groups to authenticated;
grant select, insert on public.community_messages to authenticated;
grant update on public.community_messages to authenticated;
grant select, insert on public.community_reports to authenticated;
grant select on public.community_mutes to authenticated;

-- ============ HELPERS / RPCs ============

create or replace function public.is_community_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Toggle an emoji reaction for the current user. reactions = { "emoji": ["uid", ...] }
create or replace function public.community_toggle_reaction(p_message_id uuid, p_emoji text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.community_messages%rowtype;
  v_arr jsonb;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if p_emoji is null or char_length(p_emoji) > 8 then
    raise exception 'invalid emoji';
  end if;

  select * into v_msg from public.community_messages where id = p_message_id;
  if not found or v_msg.deleted_at is not null then
    raise exception 'message not found';
  end if;

  v_arr := coalesce(v_msg.reactions -> p_emoji, '[]'::jsonb);
  if exists (select 1 from jsonb_array_elements_text(v_arr) e where e = auth.uid()::text) then
    select coalesce(jsonb_agg(e), '[]'::jsonb)
      into v_arr
      from jsonb_array_elements_text(v_arr) e
     where e <> auth.uid()::text;
  else
    v_arr := v_arr || to_jsonb(auth.uid()::text);
  end if;

  update public.community_messages
     set reactions = jsonb_set(coalesce(reactions, '{}'::jsonb), array[p_emoji], v_arr)
   where id = p_message_id;
end;
$$;

-- Admin actions: 'pin' | 'unpin' | 'delete' | 'restore'
create or replace function public.community_moderate(p_message_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_community_admin() then
    raise exception 'forbidden';
  end if;

  if p_action = 'pin' then
    update public.community_messages set pinned = true, pinned_by = auth.uid() where id = p_message_id;
  elsif p_action = 'unpin' then
    update public.community_messages set pinned = false, pinned_by = null where id = p_message_id;
  elsif p_action = 'delete' then
    update public.community_messages
       set deleted_at = coalesce(deleted_at, now()), deleted_by = auth.uid()
     where id = p_message_id;
  elsif p_action = 'restore' then
    update public.community_messages set deleted_at = null, deleted_by = null where id = p_message_id;
  else
    raise exception 'unknown action';
  end if;
end;
$$;

-- Temporarily mute a member in a group. p_hours <= 0 removes the mute.
create or replace function public.community_mute(p_group_id uuid, p_user_id uuid, p_hours int default 24)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_community_admin() then
    raise exception 'forbidden';
  end if;
  if p_hours is null or p_hours <= 0 then
    delete from public.community_mutes where group_id = p_group_id and user_id = p_user_id;
  else
    insert into public.community_mutes (group_id, user_id, until, created_by)
    values (p_group_id, p_user_id, now() + make_interval(hours => p_hours), auth.uid())
    on conflict (group_id, user_id)
    do update set until = excluded.until, created_by = excluded.created_by;
  end if;
end;
$$;

grant execute on function public.community_toggle_reaction(uuid, text) to authenticated;
grant execute on function public.community_moderate(uuid, text) to authenticated;
grant execute on function public.community_mute(uuid, uuid, int) to authenticated;
grant execute on function public.is_community_admin() to authenticated;

-- ============ REALTIME ============

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'community_messages'
  ) then
    alter publication supabase_realtime add table public.community_messages;
  end if;
exception when undefined_object then
  -- publication missing; nothing to do
  null;
end $$;

alter table public.community_messages replica identity full;

-- ============ SEED GROUPS ============

insert into public.community_groups (slug, name, description, kind, grade_label, read_only, sort_order) values
  ('announcements', 'الإعلانات الرسمية', 'إعلانات وإشعارات إدارة المنصة — للجميع قراءة، والنشر للمشرفين فقط.', 'official', null, true, 1),
  ('pdf-summary',    'ملخصات PDF',        'ملخصات ومراجعات مجمّعة من المدرسين — قراءة فقط.', 'official', null, true, 2),
  ('community',      'المجتمع العام',      'جروب المنصة العام — دردشة مرحة، تفاعل، ومذاكرة جماعية.', 'general', null, false, 3),
  ('grade-1',        'الأول الثانوي',      'مجموعة طلاب الأول الثانوي للنقاش والمذاكرة.', 'grade', 'الأول الثانوي', false, 4),
  ('grade-2',        'الثاني الثانوي',     'مجموعة طلاب الثاني الثانوي للنقاش والمذاكرة.', 'grade', 'الثاني الثانوي', false, 5),
  ('grade-3',        'الثالث الثانوي',     'مجموعة طلاب الثالث الثانوي — مراجعات نهائية وتنظيم.', 'grade', 'الثالث الثانوي', false, 6)
on conflict (slug) do nothing;
