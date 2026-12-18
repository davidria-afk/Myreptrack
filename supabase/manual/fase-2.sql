-- MYREPTRACK fase 2. Eenmalig uitvoeren in een leeg project, alleen via SQL Editor.
-- Bevat migraties 20261214000100 en 20261214000200. Niet opnieuw toepassen via CLI.
begin;
do $$
begin
 if exists(select from auth.users) or exists(select from storage.buckets)
 or exists(select from storage.objects)
 or exists(select from information_schema.tables where table_schema='public')
 or exists(select from pg_policies where schemaname='storage' and tablename in ('objects','buckets'))
 or not exists(select from pg_class where oid='storage.objects'::regclass and relrowsecurity)
 then raise exception 'Installatie gestopt. Controleer bestaande gegevens, tabellen en opslagregels.';
 end if;
end $$;

-- Membership is provisioned only after a trusted Auth invitation.
create table public.members (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'member' check (role in ('member','admin')),
  blocked boolean not null default false,
  last_active timestamptz,
  invited_at timestamptz not null default now()
);
create table public.profiles (
  id uuid primary key references public.members on delete cascade,
  display_name text not null default '' check (length(display_name)<=60),
  age smallint check (age between 1 and 120),
  height_cm smallint check (height_cm between 30 and 300),
  goals text not null default '' check (length(goals)<=500)
);
alter table public.members enable row level security;
alter table public.profiles enable row level security;
revoke all on public.members,public.profiles from public,anon,authenticated;
grant select on public.members,public.profiles to authenticated;
grant update(display_name,age,height_cm,goals) on public.profiles to authenticated;
grant select,insert,update on public.members to service_role;
create policy own_membership on public.members for select to authenticated using (id=(select auth.uid()));

create function public.active_member() returns boolean language sql stable
security invoker set search_path='' as $$
 select exists(select from public.members where id=auth.uid() and not blocked)
$$;
create policy own_profile on public.profiles for all to authenticated
 using (id=(select auth.uid()) and (select public.active_member()))
 with check (id=(select auth.uid()) and (select public.active_member()));

create function public.initialize_profile() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 insert into public.profiles(id) values(new.id);
 return new;
end $$;
create trigger profile_on_invite after insert on public.members
 for each row execute function public.initialize_profile();

create function public.record_activity() returns void language sql
security definer set search_path='' as $$
 update public.members set last_active=now() where id=auth.uid() and not blocked
$$;
create function public.member_directory()
returns table(id uuid,email text,role text,blocked boolean,last_active timestamptz,pending boolean)
language sql stable security definer set search_path='' as $$
 select m.id,u.email::text,m.role,m.blocked,m.last_active,u.email_confirmed_at is null
 from public.members m join auth.users u on u.id=m.id
 where exists(select from public.members a where a.id=auth.uid() and not a.blocked and a.role='admin')
 order by m.invited_at
$$;
revoke execute on function public.initialize_profile(), public.active_member(), public.record_activity(), public.member_directory() from public,anon,authenticated;
grant execute on function public.active_member(), public.record_activity(), public.member_directory() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 select name,name,false,5242880,array['image/jpeg','image/webp','image/png']
 from unnest(array['progress-photos','equipment-photos']) name;
create policy personal_photos on storage.objects for all to authenticated
 using (bucket_id in ('progress-photos','equipment-photos')
 and split_part(name,'/',1)=(select auth.uid())::text and (select public.active_member()))
 with check (bucket_id in ('progress-photos','equipment-photos')
 and split_part(name,'/',1)=(select auth.uid())::text and (select public.active_member()));
-- Serialize departures so two administrators cannot leave an orphaned group.
create function public.guard_admin_departure() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.role='admin' and not old.blocked then
   perform pg_advisory_xact_lock(86122001);
   if not exists(select from public.members where id<>old.id and role='admin' and not blocked) then
     raise exception 'Another active administrator is required';
   end if;
 end if;
 return old;
end $$;
revoke execute on function public.guard_admin_departure() from public,anon,authenticated;
create trigger keep_admin before delete on public.members
 for each row execute function public.guard_admin_departure();
commit;

select
 (select count(*) from pg_class where oid in ('public.members'::regclass,'public.profiles'::regclass) and relrowsecurity) as beveiligde_tabellen,
 (select count(*) from storage.buckets where id in ('progress-photos','equipment-photos') and public=false) as privemappen,
 (select count(*) from pg_policies where (schemaname='public' and tablename in ('members','profiles')) or (schemaname='storage' and policyname='personal_photos')) as toegangsregels;
