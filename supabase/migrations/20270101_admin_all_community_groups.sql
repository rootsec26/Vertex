-- Admin access to ALL community groups (every batch/level), not just their own.
-- Run once in: Supabase Dashboard -> SQL Editor
--
-- What this does:
--   1. vertex_is_admin()            -> true when admins.role is 'admin' or 'super_admin'
--   2. admin_join_all_community_groups() -> inserts a real membership row for the
--      caller in EVERY community_groups row, so every existing membership check
--      (get_community_groups RPC, community-messages edge function, RLS) treats
--      the admin as a member and never returns join_required / not_member.
--
-- Notes:
--   * community_group_members columns verified against the live schema:
--     (group_id, user_id, role, muted_until, banned_at, joined_at)
--   * If `role` has a CHECK constraint that rejects 'admin', change it to
--     'member' in the INSERT below — membership alone is enough for read/send.
--   * Add more roles to ADMIN_ROLES below if needed (e.g. 'doctor').

-- ============ HELPERS ============

create or replace function public.vertex_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admins a
    where a.user_id = auth.uid()
      and a.role in ('admin', 'super_admin')
  );
$$;

-- ============ RPC ============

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
  if not public.vertex_is_admin() then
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

-- ============ GRANTS ============

grant execute on function public.vertex_is_admin() to authenticated;
grant execute on function public.admin_join_all_community_groups() to authenticated;
