create table users (
  id uuid primary key,
  email text not null,
  created_at timestamp not null
);
