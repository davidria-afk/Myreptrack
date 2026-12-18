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
