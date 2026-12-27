-- Message threads (Slack-style) + DM read receipts.
alter table public.community_messages
  add column if not exists thread_root_id uuid null references public.community_messages(id) on delete cascade;

create index if not exists community_messages_thread_root_idx
  on public.community_messages (group_id, thread_root_id, created_at)
  where thread_root_id is not null;

alter table public.private_messages
  add column if not exists read_at timestamptz null;

-- Main feed excludes thread replies (forum thread_id replies were already excluded).
create or replace function public.get_community_messages(p_group_id uuid, p_limit integer default 50, p_before timestamptz default null)
returns setof public.community_messages
language plpgsql stable security definer set search_path to 'pg_catalog','public'
as $$
begin
  if auth.uid() is null then return; end if;
  if not exists (select 1 from public.community_group_members m where m.group_id=p_group_id and m.user_id=auth.uid()) then return; end if;
  if exists (select 1 from public.community_groups g where g.id=p_group_id and g.kind='staff') and not public.community_user_is_staff(auth.uid()) then return; end if;
  return query
  select * from public.community_messages
  where group_id=p_group_id and is_deleted=false and thread_id is null and thread_root_id is null
    and (p_before is null or created_at < p_before)
  order by created_at desc
  limit least(greatest(coalesce(p_limit,50),1),200);
end $$;

-- Ids for a message thread (root first, then replies oldest-first). Member-gated.
create or replace function public.community_message_thread_ids(p_root_id uuid)
returns uuid[] language plpgsql stable security definer set search_path to 'pg_catalog','public'
as $$
declare v_root public.community_messages; v_ids uuid[];
begin
  if auth.uid() is null then return null; end if;
  select * into v_root from public.community_messages where id=p_root_id and is_deleted=false;
  if not found then return null; end if;
  if not exists (select 1 from public.community_group_members m where m.group_id=v_root.group_id and m.user_id=auth.uid())
     and not public.community_user_is_admin(auth.uid()) then return null; end if;
  if exists (select 1 from public.community_groups g where g.id=v_root.group_id and g.kind='staff') and not public.community_user_is_staff(auth.uid()) then return null; end if;
  select array_agg(id order by created_at) into v_ids from (
    select id, created_at from public.community_messages where id=p_root_id
    union all
    select id, created_at from public.community_messages where thread_root_id=p_root_id and is_deleted=false
  ) t;
  return v_ids;
end $$;

-- Sender links own just-sent message into a thread root (same group, root not itself a reply).
create or replace function public.community_set_message_thread(p_message_id uuid, p_thread_root_id uuid)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public'
as $$
declare v_msg public.community_messages; v_root public.community_messages;
begin
  if auth.uid() is null then return jsonb_build_object('success',false,'error','unauthorized'); end if;
  select * into v_msg from public.community_messages where id=p_message_id and is_deleted=false;
  if not found or v_msg.sender_id <> auth.uid() then return jsonb_build_object('success',false,'error','not_found'); end if;
  select * into v_root from public.community_messages where id=p_thread_root_id and is_deleted=false;
  if not found or v_root.group_id <> v_msg.group_id or v_root.id = v_msg.id or v_root.thread_root_id is not null then
    return jsonb_build_object('success',false,'error','invalid_thread');
  end if;
  update public.community_messages set thread_root_id=p_thread_root_id, updated_at=now() where id=p_message_id;
  return jsonb_build_object('success',true);
end $$;

-- Reply counts per root for badges in the main feed.
create or replace function public.community_thread_counts(p_group_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog','public'
as $$
declare v_counts jsonb;
begin
  if auth.uid() is null then return '{}'::jsonb; end if;
  if not exists (select 1 from public.community_group_members m where m.group_id=p_group_id and m.user_id=auth.uid())
     and not public.community_user_is_admin(auth.uid()) then return '{}'::jsonb; end if;
  select coalesce(jsonb_object_agg(root_id, cnt),'{}'::jsonb) into v_counts from (
    select thread_root_id::text as root_id, count(*)::int as cnt
    from public.community_messages
    where group_id=p_group_id and thread_root_id is not null and is_deleted=false
    group by thread_root_id
  ) t;
  return v_counts;
end $$;

-- DM receipts: mark partner messages read with timestamp.
create or replace function public.dm_get_messages(p_conversation_id uuid, p_limit integer default 80, p_before timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog','public','auth'
as $$
declare v_uid uuid:=auth.uid(); v_conv public.dm_conversations; v_partner record; v_messages jsonb;
begin
  select * into v_conv from public.dm_conversations where id=p_conversation_id;
  if not found or (v_conv.requester_id<>v_uid and v_conv.receiver_id<>v_uid) then return jsonb_build_object('success',false,'error','not_found'); end if;
  if v_conv.status='blocked' then return jsonb_build_object('success',false,'error','blocked'); end if;
  select p.id as partner_id, coalesce(p.display_name,p.full_name,p.username,'Student') as partner_name, p.username as partner_username, p.avatar_url as partner_avatar_url
    into v_partner from public.profiles p
    where p.id = case when v_conv.requester_id=v_uid then v_conv.receiver_id else v_conv.requester_id end;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'sender_id',m.sender_id,'content',m.content,'is_read',m.is_read,'read_at',m.read_at,'created_at',m.created_at) order by m.created_at asc),'[]'::jsonb)
    into v_messages from (select * from public.private_messages where conversation_id=p_conversation_id and (p_before is null or created_at<p_before) order by created_at desc limit least(greatest(coalesce(p_limit,80),1),200)) m;
  return jsonb_build_object('success',true,'status',v_conv.status,'i_am_requester',(v_conv.requester_id=v_uid),'verify_attempts',v_conv.verify_attempts,'partner',to_jsonb(v_partner),'messages',v_messages);
end $$;

create or replace function public.dm_mark_read(p_conversation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','auth'
as $$
declare v_uid uuid:=auth.uid();
begin
  update public.private_messages m set is_read=true, read_at=coalesce(m.read_at, now())
  from public.dm_conversations c
  where m.conversation_id=c.id and c.id=p_conversation_id and (c.requester_id=v_uid or c.receiver_id=v_uid) and m.sender_id<>v_uid and m.is_read=false;
  return jsonb_build_object('success',true);
end $$;
