create table public.workout_plans (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.members on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80),
 description text not null check(length(description)<=500),
 revision uuid not null default gen_random_uuid(),
 updated_at timestamptz not null default now()
);
create index plans_owner on public.workout_plans(owner_id,updated_at desc);
create table public.workout_plan_exercises (
 plan_id uuid references public.workout_plans on delete cascade,
 position integer check(position>0),
 exercise_id uuid not null references public.exercises on delete cascade,
 target_sets integer not null check(target_sets between 1 and 99),
 reps_min integer not null check(reps_min between 1 and 999),
 reps_max integer not null check(reps_max between reps_min and 999),
 rest_seconds integer not null check(rest_seconds between 0 and 3600),
 primary key(plan_id,position)
);
create index plan_exercise on public.workout_plan_exercises(exercise_id);
alter table public.workout_plans enable row level security;
alter table public.workout_plan_exercises enable row level security;
revoke all on public.workout_plans,public.workout_plan_exercises from public,anon,authenticated;
grant select on public.workout_plans,public.workout_plan_exercises to authenticated;
create policy own_plans on public.workout_plans for select to authenticated
 using (owner_id=(select auth.uid()) and (select public.active_member()));
create policy own_plan_items on public.workout_plan_exercises for select to authenticated
 using (exists(select from public.workout_plans p where p.id=plan_id));

-- Only this transaction may write the plan and its ordered targets.
create function public.save_plan(p_id uuid,p_revision uuid,p_name text,p_description text,p_items jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 new_revision uuid := gen_random_uuid();
 inserted integer;
begin
 if actor is null or public.active_member() is not true then raise exception 'Access denied'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
   raise exception 'Missing exercises';
 end if;
 if p_revision is null then
   insert into public.workout_plans(id,owner_id,name,description,revision)
   values(p_id,actor,trim(p_name),p_description,new_revision);
 else
   update public.workout_plans set name=trim(p_name),description=p_description,
    updated_at=now(),revision=new_revision
   where id=p_id and owner_id=actor and revision=p_revision;
   if not found then raise exception 'Plan changed'; end if;
   delete from public.workout_plan_exercises where plan_id=p_id;
 end if;
 insert into public.workout_plan_exercises(plan_id,position,exercise_id,target_sets,reps_min,reps_max,rest_seconds)
 select p_id,i.ord,e.id,(i.item->>'target_sets')::int,(i.item->>'reps_min')::int,
 (i.item->>'reps_max')::int,(i.item->>'rest_seconds')::int
 from jsonb_array_elements(p_items) with ordinality as i(item,ord)
 join public.exercises e on e.id=(i.item->>'exercise_id')::uuid
 where (e.owner_id is null or e.owner_id=actor) and not e.archived;
 get diagnostics inserted = row_count;
 if inserted<>jsonb_array_length(p_items) then raise exception 'Exercise unavailable'; end if;
 return new_revision;
end $$;
revoke execute on function public.save_plan(uuid,uuid,text,text,jsonb) from public,anon;
grant execute on function public.save_plan(uuid,uuid,text,text,jsonb) to authenticated;
