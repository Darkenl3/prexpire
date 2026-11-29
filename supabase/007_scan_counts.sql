-- 007: How often each account opens the scanner and how often a scan ends in
-- a saved product, for the admin site's Scans column. Counts only: no
-- images, dates, names or barcodes.
--
-- Run once in Supabase -> SQL Editor. Safe to run again.

create table if not exists public.scan_counts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  started integer not null default 0,
  saved integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.scan_counts enable row level security;
-- No policies: app users cannot read or write the table directly; they only
-- count their own events through the function below.

create or replace function public.add_scan_event(kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or kind not in ('started', 'saved') then
    return;
  end if;
  insert into public.scan_counts (user_id, started, saved)
  values (auth.uid(), case when kind = 'started' then 1 else 0 end, case when kind = 'saved' then 1 else 0 end)
  on conflict (user_id) do update
    set started = scan_counts.started + case when kind = 'started' then 1 else 0 end,
        saved = scan_counts.saved + case when kind = 'saved' then 1 else 0 end,
        updated_at = now();
end;
$$;

revoke all on function public.add_scan_event(text) from public, anon;
grant execute on function public.add_scan_event(text) to authenticated;

-- The admin site reads the counts with its server key.
grant usage on schema public to service_role;
grant select on public.scan_counts to service_role;
