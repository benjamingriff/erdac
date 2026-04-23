create table touchpoints (
  id uuid primary key,
  campaign_id uuid not null references campaigns(id),
  user_id uuid not null references users(id),
  channel text not null
);
