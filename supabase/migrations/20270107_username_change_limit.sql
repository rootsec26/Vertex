-- Limit username changes to 5 per account (server-side enforced).
alter table public.profiles
  add column if not exists username_changes_count integer not null default 0;

create or replace function public.profiles_username_change_guard()
returns trigger
language plpgsql
set search_path to 'pg_catalog','public'
as $$
begin
  -- Never trust client-supplied counter values.
  new.username_changes_count := old.username_changes_count;

  if new.username is distinct from old.username then
    -- First-time set (old was null/empty) is free.
    if old.username is null or btrim(old.username) = '' then
      return new;
    end if;
    if old.username_changes_count >= 5 then
      raise exception 'username_change_limit_reached: لقد استنفدت الحد الأقصى لتغيير اسم المستخدم (5 مرات)';
    end if;
    new.username_changes_count := old.username_changes_count + 1;
  end if;

  return new;
end $$;

drop trigger if exists profiles_username_change_guard on public.profiles;
create trigger profiles_username_change_guard
  before update on public.profiles
  for each row execute function public.profiles_username_change_guard();
