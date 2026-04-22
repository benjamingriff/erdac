create table orders (
  id uuid primary key,
  user_id uuid not null,
  total_cents integer not null
);
