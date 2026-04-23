create table campaigns (
  id uuid primary key,
  slug text not null unique,
  name text not null
);
