-- Non-destructive migration for Creator X Arena & GWIJO SONG COMPETITION
-- Safe to run multiple times (idempotent). Does NOT drop or overwrite existing data.
--
-- IMPORTANT:
-- Start date and end date for GWIJO SONG COMPETITION are intentionally NULL
-- and status is set to 'draft' until the owner supplies and approves official dates.

create table if not exists public.competitions (
  id text primary key,
  slug text unique not null,
  title text not null,
  subtitle text not null default '',
  category text not null default 'general',
  status text not null default 'draft' check (status in ('draft', 'upcoming', 'live', 'ended')),
  description text not null default '',
  cover_image text,
  start_date timestamptz,
  end_date timestamptz,
  eligibility text,
  rules jsonb not null default '[]'::jsonb,
  judging_criteria jsonb not null default '[]'::jsonb,
  prize_pool text not null default '',
  prize_details jsonb not null default '[]'::jsonb,
  entry_instructions jsonb not null default '[]'::jsonb,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.competitions enable row level security;

-- Public can read non-sample approved competitions (drafts visible to service role/admin only)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'competitions' and policyname = 'competitions_public_read'
  ) then
    create policy competitions_public_read on public.competitions
      for select
      using (is_sample = false and status in ('upcoming', 'live', 'ended'));
  end if;
end
$$;

-- Enforce one verified vote per authenticated user per competition (if competition_votes table exists)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'competition_votes'
  ) then
    create unique index if not exists idx_competition_votes_unique_user_comp
      on public.competition_votes (competition_id, user_id);
  end if;
end
$$;

-- Idempotent seed of GWIJO SONG COMPETITION awaiting owner-approved dates.
-- Replace NULL start_date/end_date and change status from 'draft' to 'live' ONLY after approval:
--
--   update public.competitions
--   set start_date = '<YYYY-MM-DDTHH:MM:SSZ>',
--       end_date = '<YYYY-MM-DDTHH:MM:SSZ>',
--       status = 'live',
--       updated_at = now()
--   where id = 'gwijo-song-competition';

insert into public.competitions (
  id,
  slug,
  title,
  subtitle,
  category,
  status,
  description,
  cover_image,
  start_date,
  end_date,
  eligibility,
  rules,
  judging_criteria,
  prize_pool,
  prize_details,
  entry_instructions,
  is_sample
)
values (
  'gwijo-song-competition',
  'gwijo-song-competition',
  'GWIJO SONG COMPETITION',
  'Single R300 First Prize — One Winner Only',
  'general',
  'draft',
  'Sing your favourite Gwijo song, record yourself and upload your video to the Arena. People vote for their favourite performance. The contestant with the highest number of valid votes wins!',
  '/og-creatorx.svg',
  null,
  null,
  'Open to registered Creator X creators submitting original live Gwijo singing performances.',
  '[
    "Sing your favourite Gwijo song, record yourself, and upload your video entry to the Arena.",
    "Prize: R300 cash for the single 1st-place winner with the highest number of valid votes. There are no automatic 2nd or 3rd prizes.",
    "Voting: One verified vote per registered Creator X account for this competition.",
    "No self-voting: Contestants cannot vote for their own entry.",
    "Anti-manipulation: Duplicate, automated, bot, or suspicious votes may be disqualified during winner verification.",
    "Dates will be published once approved by Creator X."
  ]'::jsonb,
  '[
    "Highest number of verified valid community votes"
  ]'::jsonb,
  'R300 (1st Place Winner Only)',
  '[
    {
      "place": "1st Place Winner",
      "reward": "R300",
      "description": "Single winner only — awarded to the contestant with the highest number of verified valid votes. No automatic 2nd or 3rd prize."
    }
  ]'::jsonb,
  '[
    "Open the Arena and select GWIJO SONG COMPETITION once live.",
    "Record or upload your video singing your favourite Gwijo song.",
    "Read and accept the competition rules and submit your entry.",
    "Share your performance so registered viewers can cast their verified vote."
  ]'::jsonb,
  false
)
on conflict (id) do nothing;
