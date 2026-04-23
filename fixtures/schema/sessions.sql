create table sessions (
  id uuid primary key,
  user_id uuid not null references users(id),
  referrer_campaign_id uuid references campaigns(id),
  started_at timestamp not null,
  testy bool not null
);
