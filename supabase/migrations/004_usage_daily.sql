-- Anonymous usage counts (founder order 2026-12-08, handoffs/USAGE_COUNT_STANDARD.md).
-- Numbers only: no id, cookie, IP, email or location is ever stored.
-- One row per (day, feature). Visitors can only add to counts through usage_ping();
-- they cannot read or write the table. Signed-in admins can read it.

create table if not exists usage_daily (
  day      date not null,
  feature  text not null,
  browsers integer not null default 0,  -- browsers that used the feature that day
  opens    integer not null default 0,  -- total times it was used
  primary key (day, feature)
);

alter table usage_daily enable row level security;

drop policy if exists "auth read usage" on usage_daily;
create policy "auth read usage" on usage_daily
  for select to authenticated using (true);

revoke all on usage_daily from anon;

create or replace function usage_ping(p_day date, p_features jsonb, p_new text[] default null, p_late boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  k text;
  v integer;
  allowed constant text[] := array['visit','home','category_filter','product','request_pricing_open','request_pricing_sent'];
begin
  if p_day is null or p_day < current_date - 30 or p_day > current_date + 1 then return; end if;
  if jsonb_typeof(p_features) <> 'object' then return; end if;
  if (select count(*) from jsonb_object_keys(p_features)) > 60 then return; end if;

  for k, v in
    select key, case when jsonb_typeof(value) = 'number' then least(greatest(value::numeric::int, 0), 500) else 0 end
    from jsonb_each(p_features)
  loop
    if not (k = any(allowed)) then continue; end if;
    if v = 0 then continue; end if;
    insert into usage_daily as u (day, feature, browsers, opens)
    values (p_day, k,
            case when not p_late or k = any(coalesce(p_new, '{}')) then 1 else 0 end,
            v)
    on conflict (day, feature) do update
      set browsers = u.browsers + excluded.browsers,
          opens    = u.opens + excluded.opens;
  end loop;
end;
$$;

revoke all on function usage_ping(date, jsonb, text[], boolean) from public;
grant execute on function usage_ping(date, jsonb, text[], boolean) to anon, authenticated;
