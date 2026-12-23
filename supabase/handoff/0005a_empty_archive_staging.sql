-- Fresh isolated staging ONLY: prerequisite for 0006 and 0007.
-- Existing production archive is authoritative; never rebuild or import it here.
begin;
create schema if not exists pagifarm_import;
revoke all on schema pagifarm_import from public,anon,authenticated;
create table if not exists pagifarm_import.source_files (
 sha256 text primary key, filename text not null, source_row_count integer not null check(source_row_count>=0), sheets jsonb not null
);
create table if not exists pagifarm_import.source_rows (
 file_sha text not null references pagifarm_import.source_files(sha256),
 sheet_name text not null, source_row integer not null check(source_row>0),
 cell_values jsonb not null, cell_formulas jsonb not null,
 primary key(file_sha,sheet_name,source_row)
);
alter table pagifarm_import.source_files enable row level security;
alter table pagifarm_import.source_rows enable row level security;
revoke all on pagifarm_import.source_files,pagifarm_import.source_rows from public,anon,authenticated;
commit;
