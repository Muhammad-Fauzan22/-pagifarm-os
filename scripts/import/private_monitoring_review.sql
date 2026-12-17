-- Restricted staging for genuine historical observations. Not a public application table.
create schema if not exists pagifarm_import;
create table if not exists pagifarm_import.monitoring_review (
  file_sha text not null,
  sheet_name text not null,
  source_row integer not null,
  inspection_date date not null,
  area_code text not null,
  disposition text not null check (disposition in ('candidate','unknown_area','empty_observation','invalid_numeric','invalid_condition','conflicting_observation','duplicate_exact')),
  proposed_record jsonb,
  reviewed_at timestamptz not null default now(),
  primary key (file_sha,sheet_name,source_row),
  foreign key (file_sha,sheet_name,source_row) references pagifarm_import.source_rows(file_sha,sheet_name,source_row),
  check ((disposition = 'candidate') = (proposed_record is not null))
);
alter table pagifarm_import.monitoring_review enable row level security;
revoke all on pagifarm_import.monitoring_review from public, anon, authenticated;
