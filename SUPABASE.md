# Connecting Vertex to Supabase

The UI is fully componentised and reads/writes **only** through `src/lib/store.tsx`.
To go live, replace the mock state/actions there (look for `TODO(supabase)` comments).

| UI concept            | Supabase                                                   |
| --------------------- | ---------------------------------------------------------- |
| `login` / `logout`    | `supabase.auth.signInWithOAuth({ provider: 'google' })` / `signOut()` |
| `AppShell` guard      | `supabase.auth.getSession()` or Next middleware            |
| `me`, `users`         | `profiles` table (id = `auth.users.id`)                    |
| `channels`            | `channels` + `channel_members`                             |
| `messages`            | `messages` + Realtime `postgres_changes` (INSERT)          |
| `forums/questions`    | `forums`, `questions`, `answers`                           |
| `dmRequests`/invite   | `dm_requests`, `invite_codes`                              |

## Suggested schema

```sql
create type role_t as enum ('founder','teacher','moderator','staff','top_student','student');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  username text unique not null,
  grade text,
  role role_t not null default 'student',
  status text,
  bio text check (char_length(bio) <= 120),
  avatar_gradient int not null default 0,
  avatar_glyph text not null default 'initial'
  -- NOTE: intentionally NO avatar_url / photo column.
);

create table channels (
  id text primary key,
  kind text check (kind in ('official','grade','dm')),
  name text, description text,
  read_only boolean default false
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  channel_id text references channels,
  author_id uuid references profiles,
  body text not null,
  reply_to uuid references messages,
  attachment jsonb,            -- {type:'pdf', name, size} (PDF only, staff-written)
  created_at timestamptz default now()
);

create table questions (
  id uuid primary key default gen_random_uuid(),
  forum_id text, subject text, title text, body text,
  author_id uuid references profiles,
  accepted_answer_id uuid,
  created_at timestamptz default now()
);
create table answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid references questions on delete cascade,
  author_id uuid references profiles, body text,
  created_at timestamptz default now()
);
```

## RLS ideas

- `profiles`: everyone authenticated can `select`; a user may `update` only their own row, and only `bio`, `status`, `avatar_*` (use a column-level grant or a view). `role`, `name`, `username` managed by admins.
- `messages`: `insert` allowed only if the channel is **not** `read_only` (or the user's role is founder/teacher/staff) and the user is a member.
- `questions.accepted_answer_id`: `update` only by the question author or users with role in (founder, teacher, moderator, staff).
- `dm` channels: members only; creation via an RPC that validates an invite code / accepted request.

## Realtime

Subscribe in the store, e.g.:

```ts
supabase.channel(`room:${channelId}`)
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `channel_id=eq.${channelId}` },
      (payload) => appendMessage(payload.new))
  .subscribe();
```
