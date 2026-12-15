-- Resort "shutdown" villa clean (villa being closed off).
alter type public.task_type add value if not exists 'shutdown' after 'vacant';
