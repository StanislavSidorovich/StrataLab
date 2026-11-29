-- Quaera Lab: homework test, part 3: WHO MAY SEE THE RIGHT ANSWERS. Run it after 0004_homework.sql, once.
--
-- WHAT IT DOES: the lecturer chooses, per test, when students are shown the right answers: 'never', 'finish' (a student sees them
-- after answering every scored question) or 'close' (everybody sees them once the lecturer closed the test or its last day passed).
-- The server decides: home_submit no longer sends the right answer with a verdict (0004 did), and the new function
-- home_answers_reveal gives the right answers only when the test's rule allows it for that browser.
--   column     home_tests.reveal              'never' | 'finish' | 'close'   (default 'close'; a test made before this file gets 'close')
--   new        home_set_reveal(code, secret, reveal)    the lecturer sets the rule (also right after home_create)
--   new        home_answers_reveal(code, token)         {allowed, mode, answers:{q_key: "B" | ["WHERE","HAVING"] | null}}
--   replaced   home_status   (adds `reveal`)           home_submit (no `right` any more)
-- For a `write` question the answer is null: the server keeps only the hash of the right result, the reference query is part of
-- the question set in the page, which the page shows once `allowed` is true.
-- NOTE: the page itself carries the question sets, so this is a rule of fair play for the screens, not protection against a student
-- who reads the page's code. It is homework, not an exam.
--
-- HOW TO RUN: once, in the Supabase dashboard → SQL editor → paste the whole file → Run (0004 must have been run before).
-- IT IS SAFE TO RE-RUN: `add column if not exists`, `create or replace function`, grants repeated. Re-running changes no data.
-- Do NOT run 0004 again after this file: 0004 would put its old home_submit back (it sends `right`). If you must, run 0005 again after it.
--
-- ------------------------------------------------------------------------------------------------- TEST PLAN (after running)
-- As the `postgres` role in the SQL editor:
--  1. select public.home_create('starter', 'Reveal test', null, '{"q1":{"kind":"choice","right":"B"},"q2":{"kind":"tap","accept":[["where"],["having"]]}}'::jsonb, '["q1","q2"]'::jsonb);
--     → {code, secret}. select public.home_status('<code>');  → includes "reveal":"close"
--  2. select public.home_set_reveal('<code>', '<secret>'::uuid, 'finish');   → 'ok'   ('never', 'close' too; another word: 'invalid'; a wrong secret: 'unknown')
--  3. select public.home_submit('<code>', gen_random_uuid(), 'q1', '"A"'::jsonb);   → {"correct":false,...} with NO "right"
--  4. select public.home_answers_reveal('<code>', '<that token>'::uuid);   → {"allowed":false,"mode":"finish"} until both questions are answered
--     after answering q1 and q2 with that token → {"allowed":true,"mode":"finish","answers":{"q1":"B","q2":["where","having"]}}
--  5. select public.home_set_reveal('<code>', '<secret>'::uuid, 'close'); a new token gets allowed:false; after
--     select public.home_close('<code>', '<secret>'::uuid, true);  every token (even one that never answered) gets allowed:true.
--  6. select public.home_set_reveal('<code>', '<secret>'::uuid, 'never'); → allowed:false always, closed or not.

alter table public.home_tests add column if not exists reveal text not null default 'close' check (reveal in ('never', 'finish', 'close'));

-- ---------------------------------------------------------------------------------------------- functions

-- What anyone with the code may see: {title, set, closed, closes_at, reveal}. null for an unknown (or deleted) test.
create or replace function public.home_status(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.home_tests%rowtype;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' then return null; end if;
  select * into t from public.home_tests where code = p_code;
  if not found then return null; end if;
  return jsonb_build_object('title', t.title, 'set', t.set_id, 'closed', not public.home_is_open(t), 'closes_at', t.closes_at, 'reveal', t.reveal);
end;
$$;

-- The lecturer chooses when the right answers are shown. 'ok' | 'unknown' (wrong code or secret) | 'invalid'.
create or replace function public.home_set_reveal(p_code text, p_secret uuid, p_reveal text)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_secret is null or p_reveal is null or p_reveal not in ('never', 'finish', 'close') then return 'invalid'; end if;
  update public.home_tests set reveal = p_reveal where code = p_code and secret = p_secret;
  return case when found then 'ok' else 'unknown' end;
end;
$$;

-- A student sends an answer: as in 0004, but the right answer is NOT sent with the verdict (see home_answers_reveal).
-- → {correct, first, retries} or {error:'closed'|'unknown'|'full'|'bad'|'limit'}.
create or replace function public.home_submit(p_code text, p_token uuid, p_q_key text, p_answer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t        public.home_tests%rowtype;
  v_key    jsonb;
  v_ok     boolean;
  v_old    public.home_answers%rowtype;
  v_n      int;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_token is null or p_q_key is null or p_q_key !~ '^[A-Za-z0-9:_-]{1,40}$' or p_answer is null then
    return jsonb_build_object('error', 'bad');
  end if;
  select * into t from public.home_tests where code = p_code;
  if not found then return jsonb_build_object('error', 'unknown'); end if;
  if not public.home_is_open(t) then return jsonb_build_object('error', 'closed'); end if;
  v_key := t.answer_key -> p_q_key;
  if v_key is null or not public.home_answer_ok(v_key, p_answer) then return jsonb_build_object('error', 'bad'); end if;
  v_ok := public.home_is_correct(v_key, p_answer);

  if not exists (select 1 from public.home_students where code = p_code and token = p_token) then
    if (select count(*) from public.home_students where code = p_code) >= 500 then return jsonb_build_object('error', 'full'); end if;
    insert into public.home_students (code, token) values (p_code, p_token) on conflict (code, token) do nothing;
  end if;

  -- the first answer: inserted once; a second tap at the same moment finds the row and falls through to the retry path
  insert into public.home_answers (code, token, q_key, answer, correct) values (p_code, p_token, p_q_key, p_answer, v_ok)
    on conflict (code, token, q_key) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 1 then
    return jsonb_build_object('correct', v_ok, 'first', true, 'retries', 0);
  end if;

  select * into v_old from public.home_answers where code = p_code and token = p_token and q_key = p_q_key;
  if v_old.answer = p_answer then
    return jsonb_build_object('correct', v_old.correct, 'first', true, 'retries', v_old.retries);
  end if;
  if v_old.retries >= 20 then return jsonb_build_object('error', 'limit'); end if;
  update public.home_answers set retries = retries + 1 where code = p_code and token = p_token and q_key = p_q_key
    returning retries into v_n;
  return jsonb_build_object('correct', v_ok, 'first', false, 'retries', v_n);
end;
$$;

-- The right answers, when the test's rule lets this browser see them. null for an unknown test or a bad argument.
--   {allowed:false, mode}                          not (yet) allowed: nothing else is in the answer
--   {allowed:true, mode, answers:{q_key: …}}        "B" | ["where","having"] (the first accepted spelling of each gap) | null for write
-- 'never': never. 'close': once the test is closed or its last day has passed, for any browser (also one that never answered).
-- 'finish': once THIS browser has an answer to every scored question (a browser that is not in the test is never allowed).
create or replace function public.home_answers_reveal(p_code text, p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t       public.home_tests%rowtype;
  v_ok    boolean := false;
  v_n_sc  int;
  v_given int;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_token is null then return null; end if;
  select * into t from public.home_tests where code = p_code;
  if not found then return null; end if;
  if t.reveal = 'close' then
    v_ok := not public.home_is_open(t);
  elsif t.reveal = 'finish' then
    select count(*) into v_n_sc from jsonb_array_elements(t.scored);
    select count(*) into v_given from public.home_answers a
      where a.code = p_code and a.token = p_token and t.scored ? a.q_key;
    v_ok := v_n_sc > 0 and v_given >= v_n_sc;
  end if;
  if not v_ok then return jsonb_build_object('allowed', false, 'mode', t.reveal); end if;
  return jsonb_build_object('allowed', true, 'mode', t.reveal,
    'answers', coalesce((select jsonb_object_agg(k, public.home_right_answer(v)) from jsonb_each(t.answer_key) as e(k, v)), '{}'::jsonb));
end;
$$;

revoke all on function public.home_status(text) from public;
revoke all on function public.home_set_reveal(text, uuid, text) from public;
revoke all on function public.home_submit(text, uuid, text, jsonb) from public;
revoke all on function public.home_answers_reveal(text, uuid) from public;
grant execute on function public.home_status(text) to anon, authenticated;
grant execute on function public.home_set_reveal(text, uuid, text) to anon, authenticated;
grant execute on function public.home_submit(text, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.home_answers_reveal(text, uuid) to anon, authenticated;

-- Ask PostgREST to pick the new functions up at once.
notify pgrst, 'reload schema';
