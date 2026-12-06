-- Drop obsolete name column from tracks table; tracks are identified by id and sequential index
alter table public.tracks
  drop column if exists name;
