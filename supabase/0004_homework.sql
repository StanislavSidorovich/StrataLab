-- Quaera Lab: homework test (`#home=new&set=basics` creates one, students open `#home=<CODE>`, the lecturer `#home=<CODE>&key=<uuid>`).
--
-- WHAT IT IS: three tables and eight functions in the trainer's Supabase project (the same one as 0001..0003). Lab has no server
-- of its own; this is only a store. The browser calls the functions (`/rest/v1/rpc/<name>`) with the project's publishable key.
-- The tables are closed (row level security on, no policies, no grants): nobody can select or write a row directly, only through
-- the functions, which check every argument. A student never sees the key, other students' answers, or the lecturer's secret.
--
-- WHO JUDGES: the server. The test's answer key (per question: the right letter, the accepted words of each gap, or the SHA-256 of
-- the right query's normalised result) is stored by `home_create`; `home_submit` compares what a student sends with it. Lab cannot
-- prove that a student's browser computed the hash honestly: this is homework, not an exam.
--
-- HOW TO RUN: once, in the Supabase dashboard → SQL editor → paste the whole file → Run.
-- IT IS SAFE TO RE-RUN: `create … if not exists`, `create or replace function`, grants are repeated. Re-running changes no data.
-- It does not touch any other table of the project (all names start with `home_`).
--
-- Caps (also in src/core/homeApi.ts, HOME_LIMITS): a test lives 30 days by default (never past 90) and is deleted 30 days after
-- it closes; at most 30 tests are made per hour for the whole project; 500 browsers per test; 20 retries per question.
-- Only the FIRST answer to a question counts (it is stored and never changed); a retry only adds 1 to `retries`.
--
-- ------------------------------------------------------------------------------------------------- TEST PLAN (after running)
-- Run these in the SQL editor as the `postgres` role (the editor bypasses the closed tables). Use your own code/secret where shown.
--
--  1. Create (a 2-question test: one choice, one tap):
--       select public.home_create('basics', 'Plan test', null,
--         '{"q1":{"kind":"choice","right":"B"},"q2":{"kind":"tap","accept":[["where"],["having"]]}}'::jsonb, '["q1","q2"]'::jsonb);
--     → {"code":"XXXXX","secret":"<uuid>"}. Note both. Bad input gives {"error":"bad"}; a closes_at in the past or > 90 days: 'bad'.
--  2. Status (no secret needed): select public.home_status('XXXXX');            → {title, set, closed:false, closes_at}
--  3. Join:   select public.home_join('XXXXX', gen_random_uuid(), 'Ada');       → {"ok":true}    ('bad' for a bad name/token)
--  4. Submit (use one fixed token t):
--       select public.home_submit('XXXXX', 't'::uuid, 'q1', '"B"'::jsonb);      → {"correct":true,"first":true,"retries":0,"right":"B"}
--       select public.home_submit('XXXXX', 't'::uuid, 'q1', '"B"'::jsonb);      → same answer again: first:true, retries still 0
--       select public.home_submit('XXXXX', 't'::uuid, 'q1', '"C"'::jsonb);      → {"correct":false,"first":false,"retries":1,...}
--       select public.home_submit('XXXXX', 't'::uuid, 'q2', '["WHERE "," Having"]'::jsonb);  → correct:true (trim, case)
--       select public.home_submit('XXXXX', 't'::uuid, 'q9', '"A"'::jsonb);      → {"error":"bad"} (no such question)
--       select public.home_submit('NOPE2', 't'::uuid, 'q1', '"A"'::jsonb);      → {"error":"unknown"}
--     Stored row stays the first answer:  select q_key, answer, correct, retries from home_answers where code = 'XXXXX';
--  5. Stats:  select public.home_stats('XXXXX', '<secret>'::uuid);              → per question n / right share / top wrong, score distribution, csv rows
--             select public.home_stats('XXXXX', gen_random_uuid());             → null (a wrong secret looks like a wrong code)
--  6. Close:  select public.home_close('XXXXX', '<secret>'::uuid, true);        → 'ok'; then home_submit gives {"error":"closed"}, home_status closed:true
--             select public.home_close('XXXXX', '<secret>'::uuid, false);       → 'ok' (reopens, as long as closes_at is in the future)
--  7. Retry limit: submit 21 different wrong answers to one question → the 21st gives {"error":"limit"}.
--  8. Full test: insert 500 rows into home_students for a code, then home_join/home_submit from a 501st token → {"error":"full"}.
--  9. Cleanup: update home_tests set closes_at = now() - interval '31 days' where code = 'XXXXX'; select home_create(...) again;
--     the old test, its students and answers are gone (cascade).
-- 10. Rights: as `anon` (set role anon; select * from home_tests;) → permission denied. Reset role afterwards.

create table if not exists public.home_tests (
  code       text primary key check (code ~ '^[A-Z2-9]{5}$'),
  secret     uuid not null default gen_random_uuid(),
  set_id     text not null check (set_id ~ '^[a-z0-9_-]{1,40}$'),
  title      text not null check (char_length(title) between 1 and 80),
  created_at timestamptz not null default now(),
  closes_at  timestamptz not null default now() + interval '30 days',
  closed     boolean not null default false,
  -- per question key: {"kind":"choice","right":"B"} | {"kind":"tap"|"type","accept":[["where"],["having"]]} | {"kind":"write","hash":"<64 hex>"}
  answer_key jsonb not null check (jsonb_typeof(answer_key) = 'object'),
  -- the question keys that count towards the score (a JSON array of strings)
  scored     jsonb not null default '[]'::jsonb check (jsonb_typeof(scored) = 'array')
);

-- one row per browser per test: no IP, a random token the browser made up, a name only if the student typed one
create table if not exists public.home_students (
  code       text not null references public.home_tests (code) on delete cascade,
  token      uuid not null,
  name       text null check (name is null or char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (code, token)
);

-- the first answer of a student to a question; retries counts the later ones (their text is not kept)
create table if not exists public.home_answers (
  code       text not null,
  token      uuid not null,
  q_key      text not null check (q_key ~ '^[A-Za-z0-9:_-]{1,40}$'),
  answer     jsonb not null,
  correct    boolean not null,
  retries    int not null default 0 check (retries between 0 and 20),
  created_at timestamptz not null default now(),
  primary key (code, token, q_key),
  foreign key (code, token) references public.home_students (code, token) on delete cascade
);

create index if not exists home_tests_closes_idx on public.home_tests (closes_at);
create index if not exists home_tests_created_idx on public.home_tests (created_at);

alter table public.home_tests    enable row level security;
alter table public.home_students enable row level security;
alter table public.home_answers  enable row level security;
-- no policies on purpose: with RLS on and no policy, a role without BYPASSRLS sees and changes nothing
revoke all on public.home_tests, public.home_students, public.home_answers from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------- helpers (not callable by the browser)

-- A gap's text made comparable: trimmed, white space collapsed, lower case, a trailing `;` dropped. Same rule as normalizeAnswer in
-- src/core/lessonFill.ts.
create or replace function public.home_norm(p_text text)
returns text
language sql
immutable
set search_path = public
as $$
  select btrim(regexp_replace(lower(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), '[\s;]+$', ''))
$$;

-- Is the answer shaped like the question's kind wants? (choice: "A".."D"; tap/type: 1..3 strings ≤ 30 chars; write: {sql ≤ 4000, hash})
create or replace function public.home_answer_ok(p_key jsonb, p_answer jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  v_kind text := p_key->>'kind';
  x      text;
begin
  if v_kind = 'choice' then
    return jsonb_typeof(p_answer) = 'string' and (p_answer #>> '{}') in ('A', 'B', 'C', 'D');
  elsif v_kind in ('tap', 'type') then
    if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) <> jsonb_array_length(p_key->'accept') then return false; end if;
    for x in select jsonb_array_elements_text(p_answer) loop
      if x is null or char_length(x) > 30 then return false; end if;
    end loop;
    return true;
  elsif v_kind = 'write' then
    return jsonb_typeof(p_answer) = 'object'
       and jsonb_typeof(p_answer->'sql') = 'string' and char_length(p_answer->>'sql') <= 4000
       and (p_answer->>'hash') ~ '^[0-9a-f]{64}$';
  end if;
  return false;
end;
$$;

-- Does the answer match the key? Assumes home_answer_ok said yes.
create or replace function public.home_is_correct(p_key jsonb, p_answer jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  v_kind text := p_key->>'kind';
  i      int;
  v_ok   boolean;
begin
  if v_kind = 'choice' then
    return (p_answer #>> '{}') = (p_key->>'right');
  elsif v_kind in ('tap', 'type') then
    for i in 0 .. jsonb_array_length(p_key->'accept') - 1 loop
      select coalesce(bool_or(public.home_norm(a) = public.home_norm(p_answer->>i) and public.home_norm(a) <> ''), false)
        into v_ok
        from jsonb_array_elements_text(p_key->'accept'->i) as t(a);
      if not v_ok then return false; end if;
    end loop;
    return true;
  elsif v_kind = 'write' then
    return (p_answer->>'hash') = (p_key->>'hash');
  end if;
  return false;
end;
$$;

-- The right answer to show a student once the first answer is in (choice, tap, type; write has none to show): a letter or a list.
create or replace function public.home_right_answer(p_key jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
begin
  if p_key->>'kind' = 'choice' then return to_jsonb(p_key->>'right'); end if;
  if p_key->>'kind' in ('tap', 'type') then
    return (select coalesce(jsonb_agg(g->>0 order by ord), '[]'::jsonb) from jsonb_array_elements(p_key->'accept') with ordinality as t(g, ord));
  end if;
  return null;
end;
$$;

-- An answer as one line of text, to group equal answers: the letter, the gaps joined by " | ", or the result's hash.
create or replace function public.home_answer_label(p_answer jsonb)
returns text
language sql
immutable
set search_path = public
as $$
  select case jsonb_typeof(p_answer)
    when 'string' then p_answer #>> '{}'
    when 'array'  then (select string_agg(public.home_norm(x), ' | ' order by ord) from jsonb_array_elements_text(p_answer) with ordinality as t(x, ord))
    else p_answer->>'hash'
  end
$$;

-- Is the test open for answers now? (not closed by the lecturer, not past closes_at)
create or replace function public.home_is_open(p_test public.home_tests)
returns boolean
language sql
stable
set search_path = public
as $$
  select not p_test.closed and p_test.closes_at > now()
$$;

revoke all on function public.home_norm(text) from public;
revoke all on function public.home_answer_ok(jsonb, jsonb) from public;
revoke all on function public.home_is_correct(jsonb, jsonb) from public;
revoke all on function public.home_right_answer(jsonb) from public;
revoke all on function public.home_answer_label(jsonb) from public;
revoke all on function public.home_is_open(public.home_tests) from public;

-- ---------------------------------------------------------------------------------------------- functions

-- A new test: {code, secret}, {error:'busy'} (30 tests in the last hour), {error:'bad'} (an argument is wrong) or {error:'collision'}.
-- p_key: {"<q_key>": {kind, …}} as described at home_tests.answer_key; p_scored: ["q1", …] (each must be a key of p_key).
-- Also deletes the tests that closed more than 30 days ago.
create or replace function public.home_create(p_set text, p_title text, p_closes_at timestamptz, p_key jsonb, p_scored jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- same as the lesson rooms: no 0, O, 1, I, L
  v_title  text := btrim(coalesce(p_title, ''));
  v_closes timestamptz := coalesce(p_closes_at, now() + interval '30 days');
  v_code   text;
  v_secret uuid;
  k        text;
  v        jsonb;
  i        int;
  j        int;
begin
  if p_set is null or p_set !~ '^[a-z0-9_-]{1,40}$' then return jsonb_build_object('error', 'bad'); end if;
  if char_length(v_title) not between 1 and 80 then return jsonb_build_object('error', 'bad'); end if;
  if v_closes <= now() or v_closes > now() + interval '90 days' then return jsonb_build_object('error', 'bad'); end if;
  if p_key is null or jsonb_typeof(p_key) <> 'object' or p_key = '{}'::jsonb or length(p_key::text) > 40000 then return jsonb_build_object('error', 'bad'); end if;
  if (select count(*) from jsonb_object_keys(p_key)) > 40 then return jsonb_build_object('error', 'bad'); end if;
  if p_scored is null or jsonb_typeof(p_scored) <> 'array' or jsonb_array_length(p_scored) > 40 then return jsonb_build_object('error', 'bad'); end if;

  for k, v in select * from jsonb_each(p_key) loop
    if k !~ '^[A-Za-z0-9:_-]{1,40}$' or jsonb_typeof(v) <> 'object' then return jsonb_build_object('error', 'bad'); end if;
    if v->>'kind' = 'choice' then
      if (v->>'right') is null or (v->>'right') not in ('A', 'B', 'C', 'D') then return jsonb_build_object('error', 'bad'); end if;
    elsif v->>'kind' in ('tap', 'type') then
      if jsonb_typeof(v->'accept') <> 'array' or jsonb_array_length(v->'accept') not between 1 and 3 then return jsonb_build_object('error', 'bad'); end if;
      for i in 0 .. jsonb_array_length(v->'accept') - 1 loop
        if jsonb_typeof(v->'accept'->i) <> 'array' or jsonb_array_length(v->'accept'->i) not between 1 and 10 then return jsonb_build_object('error', 'bad'); end if;
        if exists (select 1 from jsonb_array_elements(v->'accept'->i) e where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') not between 1 and 30) then
          return jsonb_build_object('error', 'bad');
        end if;
      end loop;
    elsif v->>'kind' = 'write' then
      if (v->>'hash') is null or (v->>'hash') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error', 'bad'); end if;
    else
      return jsonb_build_object('error', 'bad');
    end if;
  end loop;

  if exists (select 1 from jsonb_array_elements(p_scored) s where jsonb_typeof(s) <> 'string' or not (p_key ? (s #>> '{}'))) then
    return jsonb_build_object('error', 'bad');
  end if;

  delete from public.home_tests where closes_at < now() - interval '30 days';
  if (select count(*) from public.home_tests where created_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('error', 'busy');
  end if;

  for i in 1..5 loop
    v_code := '';
    for j in 1..5 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * char_length(alphabet))::int, 1);
    end loop;
    insert into public.home_tests (code, set_id, title, closes_at, answer_key, scored)
      values (v_code, p_set, v_title, v_closes, p_key, p_scored)
      on conflict (code) do nothing
      returning secret into v_secret;
    if v_secret is not null then
      return jsonb_build_object('code', v_code, 'secret', v_secret);
    end if;
  end loop;
  return jsonb_build_object('error', 'collision');
end;
$$;

-- What anyone with the code may see: {title, set, closed, closes_at}. null for an unknown (or deleted) test. `closed` is also true
-- once closes_at has passed. The answer key never leaves the server through this.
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
  return jsonb_build_object('title', t.title, 'set', t.set_id, 'closed', not public.home_is_open(t), 'closes_at', t.closes_at);
end;
$$;

-- A browser joins a test, with a name if the student typed one. {ok:true} | {error:'unknown'|'closed'|'full'|'bad'}.
-- A browser that is already in only updates its name (when a new one is given).
create or replace function public.home_join(p_code text, p_token uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t      public.home_tests%rowtype;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_token is null or (v_name is not null and char_length(v_name) > 60) then
    return jsonb_build_object('error', 'bad');
  end if;
  select * into t from public.home_tests where code = p_code;
  if not found then return jsonb_build_object('error', 'unknown'); end if;
  if not public.home_is_open(t) then return jsonb_build_object('error', 'closed'); end if;
  if exists (select 1 from public.home_students where code = p_code and token = p_token) then
    if v_name is not null then update public.home_students set name = v_name where code = p_code and token = p_token; end if;
    return jsonb_build_object('ok', true);
  end if;
  if (select count(*) from public.home_students where code = p_code) >= 500 then return jsonb_build_object('error', 'full'); end if;
  insert into public.home_students (code, token, name) values (p_code, p_token, v_name) on conflict (code, token) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

-- A student sends an answer. p_answer: "B" | ["where","having"] | {"sql":"…","hash":"<64 hex>"}.
-- → {correct, first, retries, right?} or {error:'closed'|'unknown'|'full'|'bad'|'limit'}.
--   first:true  = this is the answer that counts (the first one, or the same answer sent again: nothing changes, so a double click
--                 or a resend after a lost reply is harmless); `correct` is then the stored first result.
--   first:false = a retry: `correct` is about THIS answer, the stored first answer is unchanged, `retries` grew by 1 (max 20).
--   right       = the right answer to show (a letter, or the accepted first spelling of each gap); not for write.
-- A browser that did not join yet is joined here without a name.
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
  v_right  jsonb;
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
  v_right := public.home_right_answer(v_key);

  if not exists (select 1 from public.home_students where code = p_code and token = p_token) then
    if (select count(*) from public.home_students where code = p_code) >= 500 then return jsonb_build_object('error', 'full'); end if;
    insert into public.home_students (code, token) values (p_code, p_token) on conflict (code, token) do nothing;
  end if;

  -- the first answer: inserted once; a second tap at the same moment finds the row and falls through to the retry path
  insert into public.home_answers (code, token, q_key, answer, correct) values (p_code, p_token, p_q_key, p_answer, v_ok)
    on conflict (code, token, q_key) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 1 then
    return jsonb_strip_nulls(jsonb_build_object('correct', v_ok, 'first', true, 'retries', 0, 'right', v_right));
  end if;

  select * into v_old from public.home_answers where code = p_code and token = p_token and q_key = p_q_key;
  if v_old.answer = p_answer then
    return jsonb_strip_nulls(jsonb_build_object('correct', v_old.correct, 'first', true, 'retries', v_old.retries, 'right', v_right));
  end if;
  if v_old.retries >= 20 then return jsonb_build_object('error', 'limit'); end if;
  update public.home_answers set retries = retries + 1 where code = p_code and token = p_token and q_key = p_q_key
    returning retries into v_n;
  return jsonb_strip_nulls(jsonb_build_object('correct', v_ok, 'first', false, 'retries', v_n, 'right', v_right));
end;
$$;

-- The lecturer's numbers, for a test they hold the secret of; null for a wrong code or secret. Counts only FIRST answers.
-- {title, set, closed, closes_at, students, started, finished, scored:[…],
--  questions:[{q_key, n, right, share, top_wrong:[{answer, count, example}]}],   -- share = right / n (null when n = 0)
--  distribution:[{score, students}],                                              -- scored questions only; started students only
--  rows:[{name, student, q_key, answer, correct, at, retries}]}                   -- for the CSV; student = first 4 characters of the token
-- "started" = at least one answer; "finished" = an answer to every scored question.
-- top_wrong: up to 3 most common wrong answers; `answer` is the letter / gaps (or the result hash for write), `example` is the
-- student's SQL for write (one of them) and the same text as `answer` otherwise.
create or replace function public.home_stats(p_code text, p_secret uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t         public.home_tests%rowtype;
  v_scored  text[];
  v_n_sc    int;
  v_stud    int;
  v_started int;
  v_fin     int;
  v_qs      jsonb;
  v_dist    jsonb;
  v_rows    jsonb;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_secret is null then return null; end if;
  select * into t from public.home_tests where code = p_code and secret = p_secret;
  if not found then return null; end if;

  select coalesce(array_agg(s #>> '{}'), '{}') into v_scored from jsonb_array_elements(t.scored) s;
  v_n_sc := coalesce(array_length(v_scored, 1), 0);
  select count(*) into v_stud from public.home_students where code = p_code;

  -- per student: scored answers given and how many of them are right (started = at least one answer, finished = every scored one)
  with per as (
    select a.token,
           (count(*) filter (where a.q_key = any (v_scored)))::int as scored_n,
           (count(*) filter (where a.q_key = any (v_scored) and a.correct))::int as scored_ok
      from public.home_answers a where a.code = p_code group by a.token
  )
  select count(*)::int, (count(*) filter (where scored_n = v_n_sc))::int into v_started, v_fin from per;

  select coalesce(jsonb_agg(q order by ord), '[]'::jsonb) into v_qs
  from (
    select k.ord,
      jsonb_build_object(
        'q_key', k.q_key,
        'n', coalesce(c.n, 0),
        'right', coalesce(c.n_right, 0),
        'share', case when coalesce(c.n, 0) = 0 then null else round(c.n_right::numeric / c.n, 4) end,
        'top_wrong', coalesce((
          select jsonb_agg(jsonb_build_object('answer', w.label, 'count', w.cnt, 'example', w.example) order by w.cnt desc, w.label)
          from (
            select public.home_answer_label(a.answer) as label, count(*) as cnt,
                   min(case when jsonb_typeof(a.answer) = 'object' then left(a.answer->>'sql', 300) else public.home_answer_label(a.answer) end) as example
              from public.home_answers a
             where a.code = p_code and a.q_key = k.q_key and not a.correct
             group by public.home_answer_label(a.answer)
             order by count(*) desc, public.home_answer_label(a.answer)
             limit 3
          ) w
        ), '[]'::jsonb)
      ) as q
    from (select kk as q_key, row_number() over (order by length(kk), kk) as ord from jsonb_object_keys(t.answer_key) as kk) k
    left join (
      select a.q_key, count(*)::int as n, (count(*) filter (where a.correct))::int as n_right
        from public.home_answers a where a.code = p_code group by a.q_key
    ) c on c.q_key = k.q_key
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object('score', g.score, 'students', coalesce(d.cnt, 0)) order by g.score), '[]'::jsonb) into v_dist
  from generate_series(0, v_n_sc) as g(score)
  left join (
    select scored_ok, count(*)::int as cnt from (
      select (count(*) filter (where a.q_key = any (v_scored) and a.correct))::int as scored_ok
        from public.home_answers a where a.code = p_code group by a.token
    ) per group by scored_ok
  ) d on d.scored_ok = g.score;

  select coalesce(jsonb_agg(jsonb_build_object(
      'name', coalesce(s.name, ''), 'student', left(s.token::text, 4), 'q_key', a.q_key,
      'answer', case when jsonb_typeof(a.answer) = 'object' then a.answer->>'sql' else public.home_answer_label(a.answer) end,
      'correct', a.correct, 'at', a.created_at, 'retries', a.retries) order by s.created_at, s.token, a.created_at), '[]'::jsonb)
    into v_rows
    from public.home_answers a join public.home_students s on s.code = a.code and s.token = a.token
   where a.code = p_code;

  return jsonb_build_object(
    'title', t.title, 'set', t.set_id, 'closed', not public.home_is_open(t), 'closes_at', t.closes_at,
    'students', v_stud, 'started', v_started, 'finished', v_fin, 'scored', t.scored,
    'questions', v_qs, 'distribution', v_dist, 'rows', v_rows);
end;
$$;

-- The lecturer closes (true) or reopens (false) a test. 'ok' | 'unknown' | 'invalid'. A wrong secret looks like a wrong code.
-- Reopening does not move closes_at: an expired test stays closed.
create or replace function public.home_close(p_code text, p_secret uuid, p_closed boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_secret is null or p_closed is null then return 'invalid'; end if;
  update public.home_tests set closed = p_closed where code = p_code and secret = p_secret;
  return case when found then 'ok' else 'unknown' end;
end;
$$;

-- Only the six functions are reachable, and only by these roles; the tables and the helpers stay closed.
revoke all on function public.home_create(text, text, timestamptz, jsonb, jsonb) from public;
revoke all on function public.home_status(text) from public;
revoke all on function public.home_join(text, uuid, text) from public;
revoke all on function public.home_submit(text, uuid, text, jsonb) from public;
revoke all on function public.home_stats(text, uuid) from public;
revoke all on function public.home_close(text, uuid, boolean) from public;
grant execute on function public.home_create(text, text, timestamptz, jsonb, jsonb) to anon, authenticated;
grant execute on function public.home_status(text) to anon, authenticated;
grant execute on function public.home_join(text, uuid, text) to anon, authenticated;
grant execute on function public.home_submit(text, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.home_stats(text, uuid) to anon, authenticated;
grant execute on function public.home_close(text, uuid, boolean) to anon, authenticated;

-- Ask PostgREST to pick the new functions up at once.
notify pgrst, 'reload schema';
