-- migration2: richer customer profile
alter table customers
  add column if not exists company text,
  add column if not exists industry text,
  add column if not exists payment text,
  add column if not exists rep text,
  add column if not exists code text;
create sequence if not exists customer_code_seq start 1001;
alter table customers alter column code set default ('C-' || nextval('customer_code_seq'));
update customers set code = 'C-' || nextval('customer_code_seq') where code is null;
create unique index if not exists customers_code_key on customers(code);
grant usage on sequence customer_code_seq to authenticated;
