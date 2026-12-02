create table profiles(id uuid primary key references auth.users on delete cascade, username text, name text, role text not null default 'employee' check (role in ('admin','manager','employee')), approved boolean not null default false, active boolean not null default true, created_at timestamptz default now());
create table products(id bigserial primary key, name text not null, sku text, category text, price numeric not null default 0, qty numeric not null default 0, min_qty numeric not null default 5, created_at timestamptz default now());
create table customers(id bigserial primary key, name text not null, phone text, address text, balance numeric not null default 0, created_at timestamptz default now());
create table invoices(id bigserial primary key, customer_id bigint references customers, user_id uuid references profiles, total numeric not null, paid numeric not null default 0, method text default 'cash', created_at timestamptz default now());
create table invoice_items(id bigserial primary key, invoice_id bigint references invoices on delete cascade, product_id bigint references products, name text, qty numeric, price numeric);
create table stock_moves(id bigserial primary key, product_id bigint references products, delta numeric, reason text, user_id uuid, created_at timestamptz default now());
create table attendance(id bigserial primary key, user_id uuid references profiles, day date not null default ((now() at time zone 'Africa/Cairo')::date), t_in timestamptz, t_out timestamptz, lat double precision, lon double precision, late boolean default false, unique(user_id, day));
create table settings(key text primary key, value text);
insert into settings values('work_start','09:00'),('company','شركتي');

create or replace function me_role() returns text language sql stable security definer set search_path=public as $$ select case when approved and active then role end from profiles where id=auth.uid() $$;
create or replace function is_staff() returns boolean language sql stable security definer set search_path=public as $$ select coalesce(me_role() is not null,false) $$;
create or replace function is_mgr() returns boolean language sql stable security definer set search_path=public as $$ select coalesce(me_role() in ('admin','manager'),false) $$;
create or replace function is_adm() returns boolean language sql stable security definer set search_path=public as $$ select coalesce(me_role()='admin',false) $$;

create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare first boolean;
begin
 select not exists(select 1 from profiles) into first;
 insert into profiles(id,username,name,role,approved) values(new.id, split_part(new.email,'@',1), coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)), case when first then 'admin' else 'employee' end, first);
 return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

alter table profiles enable row level security; alter table products enable row level security; alter table customers enable row level security; alter table invoices enable row level security; alter table invoice_items enable row level security; alter table stock_moves enable row level security; alter table attendance enable row level security; alter table settings enable row level security;

create policy p_sel on profiles for select using (id=auth.uid() or is_staff());
create policy p_upd on profiles for update using (is_adm()) with check (is_adm());
create policy pr_sel on products for select using (is_staff());
create policy pr_ins on products for insert with check (is_mgr());
create policy pr_upd on products for update using (is_mgr());
create policy pr_del on products for delete using (is_adm());
create policy c_sel on customers for select using (is_staff());
create policy c_ins on customers for insert with check (is_staff());
create policy c_upd on customers for update using (is_mgr());
create policy i_sel on invoices for select using (is_mgr() or (is_staff() and user_id=auth.uid()));
create policy ii_sel on invoice_items for select using (exists(select 1 from invoices i where i.id=invoice_id));
create policy sm_sel on stock_moves for select using (is_mgr());
create policy a_sel on attendance for select using (is_mgr() or (is_staff() and user_id=auth.uid()));
create policy s_sel on settings for select using (is_staff());
create policy s_upd on settings for update using (is_adm());

-- who is present (names only) visible to all staff
create or replace function team_board() returns table(id uuid,name text,t_in timestamptz,t_out timestamptz) language sql stable security definer set search_path=public as $$
 select p.id,p.name,a.t_in,a.t_out from profiles p left join attendance a on a.user_id=p.id and a.day=((now() at time zone 'Africa/Cairo')::date) where p.approved and p.active and is_staff() order by a.t_in nulls last, p.name $$;

-- dashboard summary
create or replace function dash() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare r jsonb; d date := (now() at time zone 'Africa/Cairo')::date;
begin
 if not is_staff() then return null; end if;
 select jsonb_build_object(
  'today_total', coalesce((select sum(total) from invoices where (created_at at time zone 'Africa/Cairo')::date=d and (is_mgr() or user_id=auth.uid())),0),
  'today_count', (select count(*) from invoices where (created_at at time zone 'Africa/Cairo')::date=d and (is_mgr() or user_id=auth.uid())),
  'present', (select count(*) from attendance where day=d and t_out is null),
  'staff', (select count(*) from profiles where approved and active),
  'stock_value', case when is_mgr() then (select coalesce(sum(cost*qty),0) from products) else null end,
  'receivables', case when is_mgr() then (select coalesce(sum(balance),0) from customers) else null end,
  'week', (select coalesce(jsonb_agg(jsonb_build_object('day',g::date,'total',coalesce((select sum(total) from invoices where (created_at at time zone 'Africa/Cairo')::date=g::date and (is_mgr() or user_id=auth.uid())),0)) order by g),'[]') from generate_series(d-6,d,'1 day') g),
  'leaders', (select coalesce(jsonb_agg(x),'[]') from (select p.name, sum(i.total) total, count(*) n from invoices i join profiles p on p.id=i.user_id where (i.created_at at time zone 'Africa/Cairo')::date >= date_trunc('month',d) group by p.name order by 2 desc limit 5) x),
  'runout', (select coalesce(jsonb_agg(x),'[]') from (select p.id,p.name,p.qty, case when s.v>0 then round(p.qty/s.v) end days from products p left join lateral (select coalesce(sum(it.qty),0)/14.0 v from invoice_items it join invoices i on i.id=it.invoice_id where it.product_id=p.id and i.created_at>now()-interval '14 days') s on true where p.qty<=p.min_qty or (s.v>0 and p.qty/s.v<10) order by case when s.v>0 then p.qty/s.v else 0 end limit 8) x),
  'recent', (select coalesce(jsonb_agg(x),'[]') from (select i.id,i.total,i.created_at,p.name from invoices i join profiles p on p.id=i.user_id where is_mgr() or i.user_id=auth.uid() order by i.id desc limit 6) x)
 ) into r;
 return r;
end $$;

create or replace function create_invoice(p_customer bigint, p_items jsonb, p_paid numeric, p_method text) returns bigint language plpgsql security definer set search_path=public as $$
declare inv bigint; it jsonb; pr products%rowtype; tot numeric:=0; q numeric;
begin
 if not is_staff() then raise exception 'غير مصرح'; end if;
 if jsonb_array_length(p_items)=0 then raise exception 'الفاتورة فارغة'; end if;
 for it in select * from jsonb_array_elements(p_items) loop
  q:=(it->>'qty')::numeric; if q<=0 then raise exception 'كمية غير صحيحة'; end if;
  select * into pr from products where id=(it->>'id')::bigint for update;
  if not found then raise exception 'صنف غير موجود'; end if;
  if pr.qty<q then raise exception 'الكمية غير كافية: %', pr.name; end if;
  tot:=tot+pr.price*q;
 end loop;
 insert into invoices(customer_id,user_id,total,paid,method) values(p_customer,auth.uid(),tot,least(greatest(coalesce(p_paid,tot),0),tot),p_method) returning id into inv;
 for it in select * from jsonb_array_elements(p_items) loop
  q:=(it->>'qty')::numeric; select * into pr from products where id=(it->>'id')::bigint;
  insert into invoice_items(invoice_id,product_id,name,qty,price) values(inv,pr.id,pr.name,q,pr.price);
  update products set qty=qty-q where id=pr.id;
  insert into stock_moves(product_id,delta,reason,user_id) values(pr.id,-q,'بيع #'||inv,auth.uid());
 end loop;
 if p_customer is not null then update customers set balance=balance+(select total-paid from invoices where id=inv) where id=p_customer; end if;
 return inv;
end $$;

create or replace function adjust_stock(p_id bigint, p_delta numeric, p_reason text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_mgr() then raise exception 'غير مصرح'; end if;
 update products set qty=qty+p_delta where id=p_id;
 insert into stock_moves(product_id,delta,reason,user_id) values(p_id,p_delta,coalesce(p_reason,'تعديل يدوي'),auth.uid());
end $$;

create or replace function pay_customer(p_id bigint, p_amount numeric) returns void language plpgsql security definer set search_path=public as $$
begin if not is_mgr() then raise exception 'غير مصرح'; end if; update customers set balance=balance-p_amount where id=p_id; end $$;

create or replace function check_in(p_lat double precision, p_lon double precision) returns void language plpgsql security definer set search_path=public as $$
declare st time; nowc time := (now() at time zone 'Africa/Cairo')::time;
begin
 if not is_staff() then raise exception 'غير مصرح'; end if;
 select value::time into st from settings where key='work_start';
 insert into attendance(user_id,t_in,lat,lon,late) values(auth.uid(),now(),p_lat,p_lon,nowc>st+interval '15 minutes') on conflict (user_id,day) do nothing;
end $$;
create or replace function check_out() returns void language plpgsql security definer set search_path=public as $$
begin if not is_staff() then raise exception 'غير مصرح'; end if; update attendance set t_out=now() where user_id=auth.uid() and day=((now() at time zone 'Africa/Cairo')::date) and t_out is null; end $$;

revoke execute on all functions in schema public from public, anon;
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on all tables in schema public from anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function handle_new_user() from authenticated;
