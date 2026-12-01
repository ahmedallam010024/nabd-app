-- migration3: hardening - employees must not create customers with a preset balance
drop policy if exists c_ins on customers;
create policy c_ins on customers for insert
with check (is_staff() and coalesce(balance, 0) = 0);
