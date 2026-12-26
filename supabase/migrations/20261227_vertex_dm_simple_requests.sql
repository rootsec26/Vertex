-- Vertex: simple message-request flow for dm_conversations.
-- Same table/RPCs as the main platform, but accepting a request activates
-- the conversation immediately (no private-code exchange).
-- Statuses stay compatible: pending -> active | rejected | blocked.
-- dm_send_message / dm_get_messages / dm_list_conversations keep working
-- unchanged because they only require status = 'active'.

CREATE OR REPLACE FUNCTION public.vertex_dm_respond(
    p_conversation_id uuid,
    p_accept boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_conv public.dm_conversations;
    v_name text;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
    END IF;

    SELECT * INTO v_conv FROM public.dm_conversations WHERE id = p_conversation_id;
    IF NOT FOUND OR v_conv.receiver_id <> v_uid THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF v_conv.status <> 'pending' THEN
        RETURN jsonb_build_object('success', false, 'error', 'invalid_state');
    END IF;

    IF p_accept THEN
        UPDATE public.dm_conversations
        SET status = 'active', verified_at = now(), updated_at = now()
        WHERE id = v_conv.id
        RETURNING * INTO v_conv;
    ELSE
        UPDATE public.dm_conversations
        SET status = 'rejected', updated_at = now()
        WHERE id = v_conv.id
        RETURNING * INTO v_conv;
    END IF;

    SELECT COALESCE(display_name, full_name) INTO v_name
    FROM public.profiles WHERE id = v_uid;

    PERFORM public.dm_notify(
        v_conv.requester_id,
        CASE WHEN p_accept THEN 'تم قبول طلب المحادثة' ELSE 'تم رفض طلب المحادثة' END,
        CASE WHEN p_accept
             THEN COALESCE(v_name, 'الطالب') || ' قبل طلبك — المحادثة متاحة الآن'
             ELSE COALESCE(v_name, 'الطالب') || ' رفض طلب المحادثة الخاصة' END,
        v_uid,
        v_name,
        v_conv.id
    );

    RETURN jsonb_build_object('success', true, 'conversation', to_jsonb(v_conv));
END;
$$;

REVOKE ALL ON FUNCTION public.vertex_dm_respond(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vertex_dm_respond(uuid, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
