-- Tax & Auditing WS-1: audit clients, engagements, findings (owner-scoped)
create table if not exists audit_clients (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id) on delete cascade,
  name varchar(300) not null,
  industry varchar(120) not null default '',
  tax_id varchar(40) not null default '',
  status varchar(32) not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists audit_clients_user_idx on audit_clients(user_id, updated_at desc);

create table if not exists audit_engagements (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id) on delete cascade,
  client_id varchar(64) not null references audit_clients(id) on delete cascade,
  name varchar(300) not null,
  type varchar(60) not null default 'Statutory',
  period varchar(60) not null default '',
  assigned_to varchar(200) not null default '',
  progress integer not null default 0,
  status varchar(32) not null default 'in_progress',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists audit_engagements_user_idx on audit_engagements(user_id, updated_at desc);

create table if not exists audit_findings (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id) on delete cascade,
  client_id varchar(64) references audit_clients(id) on delete set null,
  engagement_id varchar(64) references audit_engagements(id) on delete set null,
  severity varchar(16) not null default 'med',
  title varchar(500) not null,
  description text not null default '',
  meta jsonb not null default '{}'::jsonb,
  file_id varchar(64),
  status varchar(32) not null default 'awaiting',
  source varchar(16) not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists audit_findings_user_idx on audit_findings(user_id, status, updated_at desc);
