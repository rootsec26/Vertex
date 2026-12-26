-- Vertex cleanup: WhatsApp-grade message edit + scoped moderation powers
-- for student moderators (profiles.is_moderator = true).
--
-- 1) community_messages.is_edited / edited_at + edit_community_message RPC
--    (sender-only; content arrives already sealed by the edge function).
-- 2) community_get_group_reports: reports scoped to ONE group, visible to
--    group moderators AND student moderators (admin_get_community_reports
--    stays admin-only).
-- 3) community_student_mute_member: temporary mute ONLY (no ban/kick),
--    gated by community_can_student_moderate, cannot target staff/admins.

-- ------------------------------------------------------------
-- 1. Edit own message
-- ------------------------------------------------------------
ALTER TABLE public.community_messages
    ADD COLUMN IF NOT EXISTS is_edited boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS edited_at timestamptz;

CREATE OR REPLACE FUNCTION public.edit_community_message(p_message_id uuid, p_content text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_msg public.community_messages;
    v_content text := btrim(COALESCE(p_content, ''));
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
    END IF;

    SELECT * INTO v_msg FROM public.community_messages WHERE id = p_message_id;
    IF NOT FOUND OR v_msg.is_deleted THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- Only the original sender may edit (moderators use delete instead).
    IF v_msg.sender_id <> v_uid THEN
        RETURN jsonb_build_object('success', false, 'error', 'forbidden');
    END IF;

    IF char_length(v_content) < 1 OR char_length(v_content) > 4000
       OR NOT public.community_is_valid_envelope(v_content) THEN
        RETURN jsonb_build_object('success', false, 'error', 'invalid_message');
    END IF;

    UPDATE public.community_messages
    SET content = v_content,
        is_edited = true,
        edited_at = now(),
        updated_at = now()
    WHERE id = p_message_id;

    RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.edit_community_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_community_message(uuid, text) TO authenticated, service_role;

-- ------------------------------------------------------------
-- 2. Reports scoped to a single group (mods + student mods)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.community_get_group_reports(
    p_group_id uuid,
    p_limit integer DEFAULT 100
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
    END IF;
    IF NOT public.community_can_moderate(p_group_id, v_uid)
       AND NOT public.community_can_student_moderate(p_group_id, v_uid) THEN
        RETURN jsonb_build_object('success', false, 'error', 'forbidden');
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'reports', COALESCE((
            SELECT jsonb_agg(row_data ORDER BY row_data->>'created_at' DESC)
            FROM (
                SELECT jsonb_build_object(
                    'id', r.id,
                    'group_id', r.group_id,
                    'reporter_id', r.reporter_id,
                    'reported_user_id', r.reported_user_id,
                    'message_id', r.message_id,
                    'reason', r.reason,
                    'details', r.details,
                    'status', r.status,
                    'created_at', r.created_at,
                    'reporter_username', rp.username,
                    'reporter_display_name', COALESCE(rp.display_name, rp.full_name),
                    'reported_username', sp.username,
                    'reported_display_name', COALESCE(sp.display_name, sp.full_name),
                    'message_content', msg.content
                ) AS row_data
                FROM public.community_reports r
                LEFT JOIN public.profiles rp ON rp.id = r.reporter_id
                LEFT JOIN public.profiles sp ON sp.id = r.reported_user_id
                LEFT JOIN public.community_messages msg ON msg.id = r.message_id
                WHERE r.group_id = p_group_id
                ORDER BY r.created_at DESC
                LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200)
            ) s
        ), '[]'::jsonb)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.community_get_group_reports(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.community_get_group_reports(uuid, integer) TO authenticated, service_role;

-- ------------------------------------------------------------
-- 3. Student-mod temporary mute (mute/unmute only — never ban)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.community_student_mute_member(
    p_group_id uuid,
    p_user_id uuid,
    p_duration_hours integer DEFAULT 24
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_member public.community_group_members;
    v_hours integer := LEAST(GREATEST(COALESCE(p_duration_hours, 24), 1), 72);
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
    END IF;
    IF p_user_id IS NULL OR p_user_id = v_uid THEN
        RETURN jsonb_build_object('success', false, 'error', 'invalid_message');
    END IF;
    IF NOT public.community_can_student_moderate(p_group_id, v_uid) THEN
        RETURN jsonb_build_object('success', false, 'error', 'forbidden');
    END IF;

    -- Student mods cannot mute platform admins or group owners/admins.
    IF public.community_user_is_admin(p_user_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'forbidden');
    END IF;

    v_member := public.community_member_row(p_group_id, p_user_id);
    IF v_member.user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_member');
    END IF;
    IF v_member.role IN ('admin', 'owner') THEN
        RETURN jsonb_build_object('success', false, 'error', 'forbidden');
    END IF;

    UPDATE public.community_group_members
    SET muted_until = now() + make_interval(hours => v_hours)
    WHERE group_id = p_group_id AND user_id = p_user_id;

    RETURN jsonb_build_object('success', true, 'muted_until', now() + make_interval(hours => v_hours));
END;
$$;

REVOKE ALL ON FUNCTION public.community_student_mute_member(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.community_student_mute_member(uuid, uuid, integer) TO authenticated, service_role;
