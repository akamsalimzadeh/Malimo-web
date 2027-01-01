-- Malimo RLS verification plan (run after migrations on a NON-PRODUCTION project)
-- Requires two test users (A and B) created through Supabase Auth:
--   e.g. sign in twice with two test phone numbers or create users from the
--   Dashboard and copy their UUIDs below.
-- Never run this against production.

-- 1. Replace these placeholders with real test user UUIDs and known dates.
--    \set user_a '00000000-0000-0000-0000-00000000000a'  (replace)
--    \set user_b '00000000-0000-0000-0000-00000000000b'  (replace)

-- 2. Seed one entry per user as the service role (Dashboard SQL editor runs as
--    postgres/service role, so RLS is bypassed).
-- insert into public.entries (user_id, entry_date) values ('<USER_A>', '2027-01-01'), ('<USER_B>', '2027-01-01');

-- 3. Anonymous session: must read no rows and fail writes.
-- set local role anon;
-- select count(*) from public.entries;            -- expect 0 (or permission denied)
-- reset role;

-- 4. User A reading: must see only A rows.
-- set local role authenticated;
-- select set_config('request.jwt.claims', '{"sub":"<USER_A>","role":"authenticated"}', true);
-- select user_id, count(*) from public.entries group by user_id;   -- expect only <USER_A>
-- select count(*) from public.entry_installments;                  -- expect only A children
-- select count(*) from public.profiles;                            -- expect 1 (A)
-- select count(*) from public.admin_users;                         -- expect 0 unless A is admin

-- 5. User A trying to read B's rows directly: expect 0.
-- select * from public.entries where user_id = '<USER_B>';

-- 6. User A direct writes must fail (no grants / no write policies):
-- insert into public.entries (user_id, entry_date) values ('<USER_A>', '2027-01-02');  -- expect permission denied
-- update public.entries set gas = 5;                                                   -- expect permission denied
-- delete from public.entries;                                                          -- expect permission denied

-- 7. RPC ownership checks:
-- select public.save_entry('2027-01-02', '{"installments":[],"home":[],"shopExpense":[],"profit":[],"shopRent":0,"homeRent":0,"gas":0,"water":0,"electricity":0,"external":0}'::jsonb, null);
--   expect success for A; repeat with the same expected version -> expect version_conflict.
-- select public.delete_entry('2027-01-01', null);   -- expect deleted: true for own row only.
-- select public.migrate_guest_entries('[]'::jsonb, 'missing_only'); -- expect received 0.

-- 8. User B tests the same checks and must never see A rows.

-- 9. Realtime: sign in as A on two clients, save an entry in one; the other
--    must receive an event and refetch. No events may reach a client signed
--    in as B.

-- 10. Account lifecycle dry-run (after deploying functions and setting
--     LIFECYCLE_CRON_SECRET):
-- curl -X POST "https://<PROJECT-REF>.supabase.co/functions/v1/account-lifecycle" \
--   -H "x-cron-secret: <SECRET>" -H "Content-Type: application/json" -d '{}'
--   Default response has dryRun=true and no changes.
