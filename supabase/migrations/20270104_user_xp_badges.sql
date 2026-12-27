-- Vertex XP & Badges: server-authoritative helpfulness points.
-- Run once in: Supabase Dashboard -> SQL Editor (or: supabase db query --linked -f ...)

create table if not exists public.user_xp (
  user_id uuid primary key references auth.users(id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  helpful_count integer not null default 0 check (helpful_count >= 0),
  updated_at timestamptz not null default now()
);

alter table public.user_xp enable row level security;

-- Everyone signed in may read XP for badges/leaderboard; writes are RPC-only.
drop policy if exists user_xp_select on public.user_xp;
create policy user_xp_select
  on public.user_xp
  for select to authenticated
  using (true);

revoke insert, update, delete on public.user_xp from anon, authenticated;
grant select on public.user_xp to authenticated;

-- One helpful award per actor per message (prevents toggle-off/on farming).
create table if not exists public.community_xp_events (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.community_messages(id) on delete cascade,
  group_id uuid not null references public.community_groups(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('✅', '💡')),
  xp integer not null check (xp > 0),
  helpful boolean not null default true,
  created_at timestamptz not null default now(),
  constraint community_xp_events_actor_message_key unique (message_id, actor_id)
);

create index if not exists community_xp_events_recipient_idx
  on public.community_xp_events (recipient_id, created_at desc);

alter table public.community_xp_events enable row level security;
revoke all on public.community_xp_events from anon, authenticated;

create or replace function public.award_community_xp(
  p_message_id uuid,
  p_actor_id uuid,
  p_emoji text
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_msg public.community_messages;
  v_xp integer;
  v_event_id uuid;
begin
  if p_emoji is null or p_emoji not in ('✅', '💡') then
    return 0;
  end if;
  if p_actor_id is null or p_actor_id is distinct from auth.uid() then
    return 0;
  end if;

  select * into v_msg
  from public.community_messages
  where id = p_message_id and is_deleted = false;
  if not found or v_msg.sender_id = p_actor_id then
    return 0;
  end if;

  -- The caller must actually hold this helpful reaction right now.
  if not exists (
    select 1
    from public.community_message_reactions r
    where r.message_id = p_message_id
      and r.user_id = p_actor_id
      and r.emoji = p_emoji
  ) then
    return 0;
  end if;

  v_xp := case when p_emoji = '💡' then 10 else 5 end;

  insert into public.community_xp_events (
    message_id, group_id, actor_id, recipient_id, emoji, xp, helpful
  ) values (
    p_message_id, v_msg.group_id, p_actor_id, v_msg.sender_id, p_emoji, v_xp, true
  )
  on conflict (message_id, actor_id) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return 0;
  end if;

  insert into public.user_xp (user_id, xp, helpful_count, updated_at)
  values (v_msg.sender_id, v_xp, 1, now())
  on conflict (user_id) do update
    set xp = public.user_xp.xp + excluded.xp,
        helpful_count = public.user_xp.helpful_count + 1,
        updated_at = now();

  return v_xp;
end;
$$;

revoke execute on function public.award_community_xp(uuid, uuid, text)
  from public, anon, authenticated;

-- Top interactive students for the leaderboard sheet.
create or replace function public.get_xp_leaderboard(p_limit integer default 10)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  from (
    select
      x.user_id,
      x.xp,
      x.helpful_count,
      p.display_name,
      p.full_name,
      p.username,
      p.academic_level,
      p.academic_year,
      p.is_moderator
    from public.user_xp x
    left join public.profiles p on p.id = x.user_id
    order by x.xp desc, x.helpful_count desc, x.updated_at desc
    limit least(greatest(coalesce(p_limit, 10), 1), 50)
  ) t;
$$;

grant execute on function public.get_xp_leaderboard(integer) to authenticated;

-- Helpful reactions now award XP through the same RPC path.
create or replace function public.toggle_community_reaction(p_message_id uuid, p_emoji text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
declare
    v_uid uuid := auth.uid();
    v_msg public.community_messages;
    v_removed boolean := false;
    v_reactions jsonb;
    v_xp integer := 0;
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'error', 'unauthorized');
    end if;

    if p_emoji is null or p_emoji not in ('👍', '❤️', '✅', '💡') then
        return jsonb_build_object('success', false, 'error', 'invalid_reaction');
    end if;

    select * into v_msg
    from public.community_messages
    where id = p_message_id and is_deleted = false;

    if not found then
        return jsonb_build_object('success', false, 'error', 'not_found');
    end if;

    if not exists (
        select 1
        from public.community_group_members m
        join public.community_groups g on g.id = m.group_id
        where m.group_id = v_msg.group_id
          and m.user_id = v_uid
          and (g.kind is distinct from 'staff' or public.community_user_is_staff(v_uid))
    ) and not public.community_user_is_admin(v_uid) then
        return jsonb_build_object('success', false, 'error', 'not_member');
    end if;

    delete from public.community_message_reactions
    where message_id = p_message_id
      and user_id = v_uid
      and emoji = p_emoji;
    get diagnostics v_removed = row_count;
    v_removed := v_removed > 0;

    if not v_removed then
        insert into public.community_message_reactions (message_id, group_id, user_id, emoji)
        values (p_message_id, v_msg.group_id, v_uid, p_emoji)
        on conflict (message_id, user_id, emoji) do nothing;
        if p_emoji in ('✅', '💡') then
            v_xp := public.award_community_xp(p_message_id, v_uid, p_emoji);
        end if;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
               'emoji', emoji,
               'count', cnt,
               'user_ids', uids
           )), '[]'::jsonb)
    into v_reactions
    from (
        select r.emoji,
               count(*) as cnt,
               jsonb_agg(r.user_id) as uids
        from public.community_message_reactions r
        where r.message_id = p_message_id
        group by r.emoji
    ) agg;

    return jsonb_build_object(
        'success', true,
        'reacted', not v_removed,
        'reactions', v_reactions,
        'xp_awarded', v_xp,
        'xp_amount', v_xp
    );
end;
$function$;

-- Keep badges fresh for other signed-in clients.
alter table public.user_xp replica identity full;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_xp'
  ) then
    alter publication supabase_realtime add table public.user_xp;
  end if;
exception when undefined_object then
  null;
end $$;
