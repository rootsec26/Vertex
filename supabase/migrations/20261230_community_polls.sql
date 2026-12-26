-- Vertex: live polls inside community groups/channels.
-- A poll is anchored to a regular community_messages row (message_id).

CREATE TABLE IF NOT EXISTS public.community_polls (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id uuid NOT NULL,
    group_id uuid NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE,
    creator_id uuid NOT NULL,
    question text NOT NULL,
    options jsonb NOT NULL,
    allow_multiple boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS community_polls_group_idx
    ON public.community_polls (group_id);
CREATE INDEX IF NOT EXISTS community_polls_message_idx
    ON public.community_polls (message_id);

CREATE TABLE IF NOT EXISTS public.community_poll_votes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    poll_id uuid NOT NULL REFERENCES public.community_polls(id) ON DELETE CASCADE,
    user_id uuid NOT NULL,
    option_index integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT community_poll_votes_unique UNIQUE (poll_id, user_id, option_index)
);

CREATE INDEX IF NOT EXISTS community_poll_votes_poll_idx
    ON public.community_poll_votes (poll_id);

ALTER TABLE public.community_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_poll_votes ENABLE ROW LEVEL SECURITY;

-- Members of a group can read its polls; anyone authenticated can read votes
-- counts (needed for the live bars). Writes require group membership.
DROP POLICY IF EXISTS "polls readable by authenticated" ON public.community_polls;
CREATE POLICY "polls readable by authenticated"
    ON public.community_polls FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "polls insert by group member" ON public.community_polls;
CREATE POLICY "polls insert by group member"
    ON public.community_polls FOR INSERT TO authenticated
    WITH CHECK (
        auth.uid() = creator_id
        AND EXISTS (
            SELECT 1 FROM public.community_group_members m
            WHERE m.group_id = community_polls.group_id
              AND m.user_id = auth.uid()
              AND m.banned_at IS NULL
        )
    );

DROP POLICY IF EXISTS "votes readable by authenticated" ON public.community_poll_votes;
CREATE POLICY "votes readable by authenticated"
    ON public.community_poll_votes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "votes insert by group member" ON public.community_poll_votes;
CREATE POLICY "votes insert by group member"
    ON public.community_poll_votes FOR INSERT TO authenticated
    WITH CHECK (
        auth.uid() = user_id
        AND EXISTS (
            SELECT 1
            FROM public.community_polls p
            JOIN public.community_group_members m
              ON m.group_id = p.group_id AND m.user_id = auth.uid()
            WHERE p.id = community_poll_votes.poll_id
              AND m.banned_at IS NULL
        )
    );

-- Single-choice polls: a voter may replace their previous choice, so they
-- need to delete their own vote rows.
DROP POLICY IF EXISTS "votes delete own" ON public.community_poll_votes;
CREATE POLICY "votes delete own"
    ON public.community_poll_votes FOR DELETE TO authenticated
    USING (auth.uid() = user_id);

-- Live updates for every client.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'community_polls'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.community_polls;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'community_poll_votes'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.community_poll_votes;
    END IF;
END $$;
