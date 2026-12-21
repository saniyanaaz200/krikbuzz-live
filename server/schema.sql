create table if not exists users (
  id serial primary key, email text unique not null, name text not null,
  password_hash text not null, role text not null default 'fan');

create table if not exists matches (
  id text primary key, title text not null, last_seq int not null default 0);

insert into matches (id, title) values ('demo', 'Hyderabad XI vs Mumbai XI')
  on conflict (id) do nothing;

create table if not exists balls (
  match_id text references matches(id), seq int, cycle int, innings int,
  over_no int, ball_no int, striker text, bowler text,
  runs_bat int, extras int, extra_type text, legal boolean, wicket boolean,
  commentary text, primary key (match_id, seq));

create table if not exists predictions (
  id serial primary key, match_id text, cycle int, innings int, over_no int,
  user_id int references users(id), bucket text, points int,
  unique (match_id, cycle, innings, over_no, user_id));

create table if not exists chat (
  id serial primary key, match_id text, user_id int references users(id),
  body text, created_at timestamptz default now());

create table if not exists commentary_cache (script_index int primary key, line text);

create table if not exists summaries (
  match_id text, cycle int, innings int, highlights jsonb,
  primary key (match_id, cycle, innings));
alter table summaries enable row level security;