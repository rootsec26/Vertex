-- Vertex: per-user "delete/hide" for DM conversations.
-- Hiding removes the conversation from the user's inbox only; messages and
-- the conversation itself stay intact for the other participant.

CREATE TABLE IF NOT EXISTS public.dm_conversation_hidden (
    conversation_id uuid NOT NULL REFERENCES public.dm_conversations(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (conversation_id, user_id)
);

ALTER TABLE public.dm_conversation_hidden ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hidden read own" ON public.dm_conversation_hidden;
CREATE POLICY "hidden read own"
    ON public.dm_conversation_hidden FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "hidden insert own" ON public.dm_conversation_hidden;
CREATE POLICY "hidden insert own"
    ON public.dm_conversation_hidden FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "hidden delete own" ON public.dm_conversation_hidden;
CREATE POLICY "hidden delete own"
    ON public.dm_conversation_hidden FOR DELETE TO authenticated
    USING (auth.uid() = user_id);

-- Keep the table out of realtime payloads; filtering happens client-side.
