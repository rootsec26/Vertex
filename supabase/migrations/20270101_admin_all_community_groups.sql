-- Admin access to ALL community groups (every batch/level), not just their own.
-- Run once in: Supabase Dashboard -> SQL Editor (or: supabase db query --linked -f ...)
--
-- Root cause: get_community_groups() filtered batch groups by
--   g.batch_key = profiles.academic_level, so admins only saw their own batch.
--
-- This migration:
--   1. Recreates get_community_groups() so community admins
--      (community_user_is_admin -> any row in public.admins, e.g. super_admin)
--      see EVERY batch group, and auto-join them (role='admin' membership row)
--      exactly like announcements/forum/staff groups already do.
--   2. Adds admin_join_all_community_groups() — idempotent RPC the web app
--      calls on load to self-heal membership rows for all groups.

-- ============ 1. get_community_groups: admins see all batches ============

create or replace function public.get_community_groups()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
DECLARE
    v_uid uuid := auth.uid();
    v_level text;
    v_system text;
    v_batch_slug text;
    v_group public.community_groups;
    v_member public.community_group_members;
    v_req_status text;
    v_status text;
    v_result jsonb := '[]'::jsonb;
    v_entry jsonb;
    v_is_staff boolean;
    v_is_admin boolean;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
    END IF;

    SELECT p.academic_level, p.academic_system
      INTO v_level, v_system
      FROM public.profiles p
     WHERE p.id = v_uid;

    v_is_staff := public.community_user_is_staff(v_uid);
    v_is_admin := public.community_user_is_admin(v_uid);

    IF v_level IS NOT NULL AND btrim(v_level) <> '' THEN
        v_batch_slug := public.community_batch_slug(v_level);
        INSERT INTO public.community_groups (
            slug, kind, batch_key, name_ar, name_en,
            description_ar, description_en, avatar_url, is_verified
        ) VALUES (
            v_batch_slug, 'batch', v_level,
            'مجموعة ' || v_level, 'Group ' || v_level,
            'مجموعة طلاب ' || v_level || ' على منصة الناظر',
            'Group for ' || v_level || ' students on Al-Nazir',
            '/brand-logo.png', true
        )
        ON CONFLICT DO NOTHING;
    END IF;

    FOR v_group IN
        SELECT *
        FROM public.community_groups g
        WHERE g.kind IN ('platform', 'announcements', 'forum')
           OR (g.kind = 'batch' AND g.batch_key IS NOT NULL
               AND (g.batch_key = v_level OR v_is_admin))
           OR (g.kind = 'staff' AND v_is_staff)
        ORDER BY CASE g.kind
                     WHEN 'announcements' THEN 0
                     WHEN 'platform' THEN 1
                     WHEN 'batch' THEN 2
                     WHEN 'forum' THEN 3
                     ELSE 4 END,
                 CASE WHEN g.kind = 'platform' THEN 0 ELSE 1 END,
                 g.created_at
    LOOP
        SELECT * INTO v_member
        FROM public.community_group_members m
        WHERE m.group_id = v_group.id AND m.user_id = v_uid;

        IF v_group.kind = 'staff' AND v_is_staff AND v_member.user_id IS NULL THEN
            v_member := public.community_member_row(v_group.id, v_uid);
        END IF;
        IF v_group.kind IN ('announcements', 'forum') AND v_member.user_id IS NULL THEN
            v_member := public.community_member_row(v_group.id, v_uid);
        END IF;
        -- Community admins auto-join every batch group (role='admin' row).
        IF v_group.kind = 'batch' AND v_is_admin AND v_member.user_id IS NULL THEN
            v_member := public.community_member_row(v_group.id, v_uid);
        END IF;

        SELECT r.status INTO v_req_status
        FROM public.community_join_requests r
        WHERE r.group_id = v_group.id AND r.user_id = v_uid;

        v_status := CASE
            WHEN v_member.user_id IS NOT NULL
                 AND NOT public.community_member_is_banned(v_member) THEN 'member'
            WHEN v_member.user_id IS NOT NULL THEN 'banned'
            WHEN v_req_status = 'pending' THEN 'pending'
            WHEN v_req_status = 'rejected' THEN 'rejected'
            ELSE 'none'
        END;

        v_entry := jsonb_build_object(
            'group', public.community_group_jsonb(v_group),
            'status', v_status,
            'membership', CASE
                WHEN v_member.user_id IS NULL THEN NULL
                ELSE public.community_membership_jsonb(v_group, v_member, v_uid)
            END
        );
        v_result := v_result || jsonb_build_array(v_entry);
    END LOOP;

    RETURN jsonb_build_object('success', true, 'groups', v_result);
END;
$function$;

-- ============ 2. Self-heal RPC used by the web app on load ============

create or replace function public.admin_join_all_community_groups()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_joined int := 0;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if not public.community_user_is_admin(v_uid) then
    raise exception 'forbidden';
  end if;

  insert into public.community_group_members (group_id, user_id, role, joined_at)
  select g.id, v_uid, 'admin', now()
  from public.community_groups g
  on conflict (group_id, user_id) do nothing;

  get diagnostics v_joined = row_count;
  return jsonb_build_object('success', true, 'joined', v_joined);
end;
$$;

grant execute on function public.admin_join_all_community_groups() to authenticated;
