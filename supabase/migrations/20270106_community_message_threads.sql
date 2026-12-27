-- Add thread_root_id support to send_community_message (message threads).
drop function if exists public.send_community_message(uuid,text,text,text,text,integer,text,uuid,text,text[],boolean,uuid);

create function public.send_community_message(
  p_group_id uuid, p_content text, p_message_type text default 'text',
  p_media_url text default null, p_file_name text default null, p_file_size integer default null,
  p_mime_type text default null, p_reply_to_id uuid default null, p_reply_to_content text default null,
  p_mention_usernames text[] default null, p_mention_all boolean default false, p_thread_id uuid default null,
  p_thread_root_id uuid default null
) returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','auth'
as $$
declare
  v_uid uuid := auth.uid();
  v_group public.community_groups;
  v_member public.community_group_members;
  v_is_admin boolean; v_is_mod boolean; v_is_staff_room boolean;
  v_content text := coalesce(p_content,'');
  v_reply_content text; v_reply_username text;
  v_msg public.community_messages; v_display_name text; v_username text; v_avatar text;
  v_thread public.community_threads; v_root public.community_messages;
begin
  if v_uid is null then return jsonb_build_object('success',false,'error','unauthorized'); end if;
  select * into v_group from public.community_groups where id=p_group_id;
  if not found then return jsonb_build_object('success',false,'error','not_member'); end if;
  v_is_staff_room := v_group.kind='staff';
  if v_is_staff_room and not public.community_user_is_staff(v_uid) then
    delete from public.community_group_members where group_id=p_group_id and user_id=v_uid;
    return jsonb_build_object('success',false,'error','not_member');
  end if;
  if v_group.kind='announcements' and not public.community_user_is_staff(v_uid) then
    return jsonb_build_object('success',false,'error','announcement_mode');
  end if;
  if v_group.kind='forum' and p_thread_id is null then return jsonb_build_object('success',false,'error','forum_use_threads'); end if;
  select * into v_member from public.community_group_members where group_id=p_group_id and user_id=v_uid;
  if not found then
    if public.community_user_is_admin(v_uid) or (v_group.kind in ('staff','announcements','forum') and public.community_user_is_staff(v_uid)) or v_group.kind in ('announcements','forum') then
      v_member := public.community_member_row(p_group_id, v_uid);
    else return jsonb_build_object('success',false,'error','join_required'); end if;
  end if;
  v_is_admin := public.community_user_is_admin(v_uid) or v_member.role in ('admin','owner');
  if public.community_member_is_banned(v_member) then return jsonb_build_object('success',false,'error','banned'); end if;
  if public.community_member_is_muted(v_member) then return jsonb_build_object('success',false,'error','muted'); end if;
  if v_group.announcement_mode and not v_is_admin and v_group.kind<>'announcements' then return jsonb_build_object('success',false,'error','announcement_mode'); end if;
  if p_message_type not in ('text','image','file') then return jsonb_build_object('success',false,'error','invalid_message'); end if;
  if coalesce(p_mention_all,false) and not public.community_user_is_admin(v_uid) then return jsonb_build_object('success',false,'error','forbidden'); end if;
  if p_thread_id is not null then
    select * into v_thread from public.community_threads where id=p_thread_id and group_id=p_group_id;
    if not found then return jsonb_build_object('success',false,'error','not_found'); end if;
  end if;
  if p_thread_root_id is not null then
    select * into v_root from public.community_messages where id=p_thread_root_id and group_id=p_group_id and is_deleted=false;
    if not found or v_root.thread_root_id is not null or v_root.thread_id is not null then
      return jsonb_build_object('success',false,'error','invalid_thread');
    end if;
  end if;
  if p_message_type='text' then
    if not public.community_is_valid_envelope(v_content) then return jsonb_build_object('success',false,'error','invalid_message'); end if;
  else
    if p_media_url is null or p_media_url !~ '^https://[^/\s]+/storage/v1/object/public/community-files/[A-Za-z0-9/._-]+$' then return jsonb_build_object('success',false,'error','invalid_message'); end if;
    if p_file_size is not null and (p_file_size<1 or p_file_size>10485760) then return jsonb_build_object('success',false,'error','invalid_message'); end if;
    if p_mime_type is not null and p_mime_type not in ('image/png','image/jpeg','image/webp','image/gif','application/pdf') then return jsonb_build_object('success',false,'error','invalid_message'); end if;
    if p_file_name is not null and char_length(p_file_name)>200 then return jsonb_build_object('success',false,'error','invalid_message'); end if;
  end if;
  if p_reply_to_id is not null then
    select content, sender_username into v_reply_content, v_reply_username from public.community_messages
      where id=p_reply_to_id and group_id=p_group_id and is_deleted=false;
    if not found then return jsonb_build_object('success',false,'error','reply_not_found'); end if;
    v_reply_content := coalesce(p_reply_to_content, v_reply_content);
    if v_reply_content is not null and not public.community_is_valid_envelope(v_reply_content) then return jsonb_build_object('success',false,'error','invalid_message'); end if;
  end if;
  select coalesce(p.display_name,p.full_name), p.username, p.avatar_url, coalesce(p.is_moderator,false)
    into v_display_name, v_username, v_avatar, v_is_mod from public.profiles p where p.id=v_uid;
  insert into public.community_messages (
    group_id, sender_id, content, message_type, media_url, file_name, file_size, mime_type,
    reply_to_id, reply_to_content, reply_to_sender_username, sender_display_name, sender_username,
    sender_avatar_url, sender_is_admin, sender_is_moderator, thread_id, thread_root_id
  ) values (
    p_group_id, v_uid, v_content, p_message_type, p_media_url, p_file_name, p_file_size, p_mime_type,
    p_reply_to_id, v_reply_content, v_reply_username, v_display_name, v_username, v_avatar,
    v_is_admin, coalesce(v_is_mod,false), p_thread_id, p_thread_root_id
  ) returning * into v_msg;
  if p_thread_id is not null then update public.community_threads set updated_at=now() where id=p_thread_id; end if;
  if coalesce(p_mention_all,false) then
    insert into public.notifications (user_id,user_email,title,message,type,priority,action_url,action_type,related_content_type,related_content_id,sender_id,sender_name,icon_type)
    select m.user_id,u.email,'إشارة عامة في مجتمع الناظر',coalesce(v_display_name,'أحد الأعضاء')||' أشار إليك بـ @الكل','mention','high','/community?group='||v_group.slug,'navigate','community_group',p_group_id,v_uid,v_display_name,'mention'
    from public.community_group_members m join auth.users u on u.id=m.user_id where m.group_id=p_group_id and m.user_id<>v_uid;
  elsif p_mention_usernames is not null and array_length(p_mention_usernames,1)>0 then
    insert into public.notifications (user_id,user_email,title,message,type,priority,action_url,action_type,related_content_type,related_content_id,sender_id,sender_name,icon_type)
    select p.id,u.email,'إشارة في مجتمع الناظر',coalesce(v_display_name,'أحد الأعضاء')||' أشار إليك في رسالة','mention','normal','/community?group='||v_group.slug,'navigate','community_group',p_group_id,v_uid,v_display_name,'mention'
    from public.profiles p join auth.users u on u.id=p.id
    where lower(p.username) in (select lower(btrim(x)) from unnest(p_mention_usernames) as x where btrim(x)<>'')
      and p.id<>v_uid and exists (select 1 from public.community_group_members m where m.group_id=p_group_id and m.user_id=p.id);
  end if;
  return jsonb_build_object('success',true,'message',to_jsonb(v_msg));
end $$;

revoke all on function public.send_community_message(uuid,text,text,text,text,integer,text,uuid,text,text[],boolean,uuid,uuid) from public, anon;
grant execute on function public.send_community_message(uuid,text,text,text,text,integer,text,uuid,text,text[],boolean,uuid,uuid) to authenticated;
