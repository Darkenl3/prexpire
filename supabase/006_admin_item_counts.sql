-- 006: How many items each account has added, for the admin site's Items column.
--
-- One number per account: item rows ever synced (kind 'item'), counting ones
-- later used or removed, so it shows whether someone got started. Only counts
-- leave the database: no item names, dates or photos.
-- Callable by the server role only (the admin site's secret key); app users
-- (anon, authenticated) cannot run it.
--
-- Run once in Supabase -> SQL Editor. Safe to run again.

create or replace function public.admin_item_counts()
returns table (user_id uuid, items_added bigint, items_now bigint)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id,
         count(*) as items_added,
         count(*) filter (where not r.deleted) as items_now
  from public.records r
  where r.kind = 'item'
  group by r.user_id;
$$;

revoke all on function public.admin_item_counts() from public, anon, authenticated;
grant execute on function public.admin_item_counts() to service_role;
