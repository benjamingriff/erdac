create table page_views (
  id uuid primary key,
  session_id uuid not null references sessions(id),
  path text not null,
  viewed_at timestamp not null
);
