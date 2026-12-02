create table product_costs(product_id bigint primary key references products on delete cascade, cost numeric not null default 0);
-- backfill only when restoring over an old schema that still has products.cost
do $$ begin
  if exists (select 1 from information_schema.columns where table_name='products' and column_name='cost') then
    insert into product_costs select id, cost from products;
  end if;
end $$;
alter table products drop column if exists cost;
alter table product_costs enable row level security;
create policy pcs on product_costs for select using (is_mgr());
create policy pci on product_costs for insert with check (is_mgr());
create policy pcu on product_costs for update using (is_mgr());
grant select,insert,update,delete on product_costs to authenticated;
create or replace function dash() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare r jsonb; d date := (now() at time zone 'Africa/Cairo')::date;
begin
 if not is_staff() then return null; end if;
 select jsonb_build_object(
  'today_total', coalesce((select sum(total) from invoices where (created_at at time zone 'Africa/Cairo')::date=d and (is_mgr() or user_id=auth.uid())),0),
  'today_count', (select count(*) from invoices where (created_at at time zone 'Africa/Cairo')::date=d and (is_mgr() or user_id=auth.uid())),
  'present', (select count(*) from attendance where day=d and t_out is null),
  'staff', (select count(*) from profiles where approved and active),
  'stock_value', case when is_mgr() then (select coalesce(sum(pc.cost*p.qty),0) from products p join product_costs pc on pc.product_id=p.id) else null end,
  'receivables', case when is_mgr() then (select coalesce(sum(balance),0) from customers) else null end,
  'week', (select coalesce(jsonb_agg(jsonb_build_object('day',g::date,'total',coalesce((select sum(total) from invoices where (created_at at time zone 'Africa/Cairo')::date=g::date and (is_mgr() or user_id=auth.uid())),0)) order by g),'[]') from generate_series(d-6,d,'1 day') g),
  'leaders', (select coalesce(jsonb_agg(x),'[]') from (select p.name, sum(i.total) total, count(*) n from invoices i join profiles p on p.id=i.user_id where (i.created_at at time zone 'Africa/Cairo')::date >= date_trunc('month',d) group by p.name order by 2 desc limit 5) x),
  'runout', (select coalesce(jsonb_agg(x),'[]') from (select p.id,p.name,p.qty, case when s.v>0 then round(p.qty/s.v) end days from products p left join lateral (select coalesce(sum(it.qty),0)/14.0 v from invoice_items it join invoices i on i.id=it.invoice_id where it.product_id=p.id and i.created_at>now()-interval '14 days') s on true where p.qty<=p.min_qty or (s.v>0 and p.qty/s.v<10) order by case when s.v>0 then p.qty/s.v else 0 end limit 8) x),
  'recent', (select coalesce(jsonb_agg(x),'[]') from (select i.id,i.total,i.created_at,p.name from invoices i join profiles p on p.id=i.user_id where is_mgr() or i.user_id=auth.uid() order by i.id desc limit 6) x)
 ) into r;
 return r;
end $$;

