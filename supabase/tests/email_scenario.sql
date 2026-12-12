-- test data: user A (email on), user B (email off), user C (invalid email)
insert into auth.users (id, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.com', '{"full_name":"Ayşe A"}'),
 ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.com', '{"full_name":"Bora B"}'),
 ('cccccccc-0000-0000-0000-000000000003', 'not-an-email', '{"full_name":"Can C"}');
update public.profiles set notify_email = false where id = 'bbbbbbbb-0000-0000-0000-000000000002';

create temp table d as select (now() at time zone 'Europe/Istanbul')::date as today;

insert into public.products (id, user_id, product_name) values
 ('10000000-0000-0000-0000-000000000030', 'aaaaaaaa-0000-0000-0000-000000000001', 'TV 30'),
 ('10000000-0000-0000-0000-000000000007', 'aaaaaaaa-0000-0000-0000-000000000001', 'Fridge 7'),
 ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Phone 1'),
 ('10000000-0000-0000-0000-000000000045', 'aaaaaaaa-0000-0000-0000-000000000001', 'Laptop 45'),
 ('10000000-0000-0000-0000-000000000020', 'aaaaaaaa-0000-0000-0000-000000000001', 'Kettle 20'),
 ('20000000-0000-0000-0000-000000000007', 'bbbbbbbb-0000-0000-0000-000000000002', 'B Oven 7'),
 ('30000000-0000-0000-0000-000000000007', 'cccccccc-0000-0000-0000-000000000003', 'C Mixer 7');

insert into public.warranties (product_id, user_id, expiration_date)
select p.id, p.user_id, d.today + x.days from public.products p, d,
 (values ('10000000-0000-0000-0000-000000000030'::uuid, 30), ('10000000-0000-0000-0000-000000000007', 7),
         ('10000000-0000-0000-0000-000000000001', 1), ('10000000-0000-0000-0000-000000000045', 45),
         ('10000000-0000-0000-0000-000000000020', 20),
         ('20000000-0000-0000-0000-000000000007', 7), ('30000000-0000-0000-0000-000000000007', 7)) x(pid, days)
where p.id = x.pid;

insert into public.maintenance_tasks (id, product_id, user_id, task_name, due_date)
select v.id, '10000000-0000-0000-0000-000000000030', 'aaaaaaaa-0000-0000-0000-000000000001', v.name, d.today + v.days
from d, (values ('40000000-0000-0000-0000-000000000003'::uuid, 'Clean filter', 3),
                ('40000000-0000-0000-0000-000000000000', 'Oil change', 0),
                ('40000000-0000-0000-0000-000000000099', 'Ancient task', -99)) v(id, name, days);

select 'run1' as step, public.generate_notifications() as added;
select 'run2 (must be 0)' as step, public.generate_notifications() as added;
select p.product_name, n.notification_type, n.email_status, n.title
  from public.notifications n left join public.products p on p.id = n.product_id
 order by n.notification_type, p.product_name;
