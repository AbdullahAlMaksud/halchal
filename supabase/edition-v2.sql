-- Rebuildable private relational index. The versioned JSON in daily_logs
-- stays the atomic publication and backup boundary on existing installations.
begin;
create schema if not exists archive_v2;
revoke all on schema archive_v2 from public;
create table if not exists archive_v2.events(day date, id text, item jsonb not null, primary key(day,id));
create table if not exists archive_v2.articles(day date, url text, item jsonb not null, primary key(day,url));
create table if not exists archive_v2.locations(day date, event_id text, area text, primary key(day,event_id,area));
create table if not exists archive_v2.sources(day date, event_id text, url text, primary key(day,event_id,url));
create table if not exists archive_v2.corrections(day date, event_id text, seq bigint, item jsonb not null, primary key(day,event_id,seq));
create table if not exists archive_v2.prices(day date, city text, product text, item jsonb not null, primary key(day,city,product));
alter table archive_v2.events enable row level security;
alter table archive_v2.articles enable row level security;
alter table archive_v2.locations enable row level security;
alter table archive_v2.sources enable row level security;
alter table archive_v2.corrections enable row level security;
alter table archive_v2.prices enable row level security;
create index if not exists source_url_idx on archive_v2.sources(url);
create or replace function archive_v2.publish(d date,s jsonb) returns void language plpgsql set search_path=archive_v2,pg_catalog as $$
begin
 delete from locations where day=d;
 delete from sources where day=d;
 delete from corrections where day=d;
 delete from prices where day=d;
 delete from events where day=d;
 delete from articles where day=d;
 if s is null or s->>'version' is distinct from '2' then return; end if;
 insert into events select d,e->>'id',e-'history'-'sources' from jsonb_array_elements(s->'events') e;
 insert into articles select d,a->>'url',a from jsonb_array_elements(s->'articleLinks') a;
 insert into locations select distinct d,e->>'id',a from jsonb_array_elements(s->'events') e, jsonb_array_elements_text(coalesce(e->'districts','[]') || coalesce(e->'countries','[]')) a;
 insert into sources select distinct d,e->>'id',a->>'url' from jsonb_array_elements(s->'events') e,jsonb_array_elements(e->'sources') a;
 insert into corrections select d,e->>'id',h.n,h.item from jsonb_array_elements(s->'events') e,jsonb_array_elements(e->'history') with ordinality h(item,n);
 insert into prices select d,p->>'city',p->>'product',p from jsonb_array_elements(s->'prices') p;
end $$;
create or replace function archive_v2.sync() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if tg_op='DELETE' then perform archive_v2.publish(old.day,null);
 else perform archive_v2.publish(new.day,new.snapshot); end if;
 return null;
end $$;
revoke execute on all functions in schema archive_v2 from public;
create or replace trigger sync_edition after insert or update or delete on public.daily_logs for each row execute function archive_v2.sync();
select archive_v2.publish(day,snapshot) from public.daily_logs where snapshot->>'version'='2';
commit;
