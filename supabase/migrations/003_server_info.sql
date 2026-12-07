-- what each server reports about its settings, so the website can explain empty pages
alter table ah_servers add column if not exists info jsonb not null default '{}';
