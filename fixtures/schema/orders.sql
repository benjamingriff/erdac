create table orders (
  id uuid primary key,
  user_id uuid not null references users(id),
  total_cents integer not null,
  testy bool not null
);
