create table public.exercises (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid default auth.uid() references public.members on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80),
 muscle text not null check(muscle in ('chest','back','shoulders','biceps','triceps','quads','hamstrings','glutes','calves','core')),
 equipment text not null check(length(trim(equipment)) between 1 and 60),
 weight_mode text not null check(weight_mode in ('total','each','body','added','assisted')),
 instructions text not null default '' check(length(instructions)<=1500),
 archived boolean not null default false,
 revision uuid not null default gen_random_uuid()
);
create index exercises_owner on public.exercises(owner_id);
alter table public.exercises enable row level security;
revoke all on public.exercises from public, anon, authenticated;
grant select,insert(name,muscle,equipment,weight_mode,instructions),
 update(name,muscle,equipment,weight_mode,instructions,archived,revision)
 on public.exercises to authenticated;
create policy read_library on public.exercises for select to authenticated
 using ((select public.active_member()) and (owner_id is null or owner_id=(select auth.uid())));
create policy private_exercises on public.exercises for all to authenticated
 using ((select public.active_member()) and owner_id=(select auth.uid()))
 with check ((select public.active_member()) and owner_id=(select auth.uid()));

create table public.exercise_preferences (
 owner_id uuid default auth.uid() references public.members on delete cascade,
 exercise_id uuid references public.exercises on delete cascade,
 favorite boolean not null default false,
 notes text not null default '' check(length(notes)<=1000),
 primary key(owner_id,exercise_id)
);
create index preference_exercise on public.exercise_preferences(exercise_id);
alter table public.exercise_preferences enable row level security;
revoke all on public.exercise_preferences from public, anon, authenticated;
grant select,insert,update on public.exercise_preferences to authenticated;
create policy own_preferences on public.exercise_preferences for all to authenticated
 using (owner_id=(select auth.uid()) and (select public.active_member()))
 with check (owner_id=(select auth.uid()) and (select public.active_member())
 and exists(select from public.exercises e where e.id=exercise_id));

insert into public.exercises(owner_id,name,muscle,equipment,weight_mode) values
(null,'Bench press','chest','Barbell','total'),
(null,'Incline dumbbell press','chest','Dumbbells','each'),
(null,'Push-up','chest','Bodyweight','body'),
(null,'Lat pulldown','back','Cable','total'),
(null,'Seated row','back','Cable','total'),
(null,'Assisted pull-up','back','Machine','assisted'),
(null,'Shoulder press','shoulders','Dumbbells','each'),
(null,'Lateral raise','shoulders','Dumbbells','each'),
(null,'Hammer curl','biceps','Dumbbells','each'),
(null,'Barbell curl','biceps','Barbell','total'),
(null,'Triceps pushdown','triceps','Cable','total'),
(null,'Weighted dip','triceps','Dip bars','added'),
(null,'Goblet squat','quads','Kettlebell','total'),
(null,'Leg press','quads','Machine','total'),
(null,'Romanian deadlift','hamstrings','Barbell','total'),
(null,'Leg curl','hamstrings','Machine','total'),
(null,'Hip thrust','glutes','Barbell','total'),
(null,'Glute bridge','glutes','Bodyweight','body'),
(null,'Calf raise','calves','Machine','total'),
(null,'Crunch','core','Bodyweight','body');
