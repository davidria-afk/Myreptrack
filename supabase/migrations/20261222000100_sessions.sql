-- A completion is an immutable ordered snapshot, independent of later plan edits.
create function public.valid_session(items jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare movement jsonb; entry jsonb;
begin
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)=0 then return false; end if;
 for movement in select value from jsonb_array_elements(items) loop
   if (jsonb_typeof(movement->'name')='string' and length(movement->>'name') between 1 and 100
     and jsonb_typeof(movement->'exercise_id')='string'
     and movement->>'mode' in ('total','each','body','added','assisted')
     and jsonb_typeof(movement->'sets')='array' and jsonb_array_length(movement->'sets')>0) is not true then return false; end if;
   for entry in select value from jsonb_array_elements(movement->'sets') loop
     if (jsonb_typeof(entry->'kg')='number' and (entry->>'kg')::numeric between 0 and 9999
       and jsonb_typeof(entry->'reps')='number' and (entry->>'reps')::int between 1 and 999) is not true then return false; end if;
   end loop;
 end loop;
 return true;
exception when data_exception then return false;
end $$;
create table public.workout_sessions (
 owner_id uuid not null default auth.uid() references public.members on delete cascade,
 id uuid not null,
 name text not null check(length(trim(name)) between 1 and 100),
 started_at timestamptz not null,
 finished_at timestamptz not null check(finished_at>=started_at),
 items jsonb not null check(public.valid_session(items)),
 primary key(owner_id,id)
);
create index session_history on public.workout_sessions(owner_id,finished_at desc);
alter table public.workout_sessions enable row level security;
revoke all on public.workout_sessions from public, anon, authenticated;
grant select,insert on public.workout_sessions to authenticated;
create policy private_history on public.workout_sessions for select to authenticated
 using (owner_id=(select auth.uid()) and (select public.active_member()));
create policy record_session on public.workout_sessions for insert to authenticated
 with check (owner_id=(select auth.uid()) and (select public.active_member()));
