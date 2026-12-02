-- Quaera Lab: homework test, part 4: LONGER STUDENT IDS AND THE ROSTER on the lecturer's page. Run it after 0005_homework_reveal.sql, once.
--
-- WHAT IT DOES: replaces home_stats only (the lecturer's numbers). Two changes, nothing else:
--   1. the short id of a student in `rows` is the first 8 characters of the browser's random token, not 4. With 4 (16 bits) two
--      anonymous students of a class of 150 got the same id about one time in six, and the page counted them as one; with 8 (32 bits)
--      that is about one in 400,000.
--   2. a new list `roster`: every browser that opened the test, {name, student, joined}, also those that never answered, so the
--      gradebook can list "opened, nothing sent". Ordered by arrival.
-- The page works before this file is run too: the ids are then 4 characters and the gradebook lists only students who answered.
--
-- HOW TO RUN: once, in the Supabase dashboard → SQL editor → paste the whole file → Run (0004 and 0005 must have been run before).
-- IT IS SAFE TO RE-RUN: `create or replace function`, grants repeated. Changes no data.
-- Do NOT run 0005 again after this file: 0005 would put back home_stats with 4-character ids and no roster. If you must, run 0006 again after it.
-- (And, as before, never 0004 after 0005.)
--
-- ------------------------------------------------------------------------------------------------- TEST PLAN (after running)
-- As the `postgres` role in the SQL editor, with a test of yours (code and lecturer key from its link `#home=<CODE>&key=<uuid>`):
--   select jsonb_array_length(public.home_stats('<CODE>', '<key>'::uuid)->'roster');        → the number of browsers that opened it
--   select public.home_stats('<CODE>', '<key>'::uuid)->'rows'->0->>'student';               → 8 characters (when someone answered)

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
  v_roster  jsonb;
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
        'pasted_n', coalesce(c.p_n, 0),
        'pasted', coalesce(c.p_yes, 0),
        'median_s', c.med_s,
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
      select a.q_key, count(*)::int as n, (count(*) filter (where a.correct))::int as n_right,
             (count(*) filter (where jsonb_typeof(a.answer) = 'object' and jsonb_typeof(a.answer->'pasted') = 'boolean'))::int as p_n,
             (count(*) filter (where jsonb_typeof(a.answer) = 'object' and a.answer->'pasted' = 'true'::jsonb))::int as p_yes,
             round((percentile_cont(0.5) within group (order by greatest(0, extract(epoch from (a.created_at - s.created_at)))))::numeric)::int as med_s
        from public.home_answers a join public.home_students s on s.code = a.code and s.token = a.token
       where a.code = p_code group by a.q_key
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
      'name', coalesce(s.name, ''), 'student', left(s.token::text, 8), 'q_key', a.q_key,
      'answer', case when jsonb_typeof(a.answer) = 'object' then a.answer->>'sql' else public.home_answer_label(a.answer) end,
      'correct', a.correct, 'at', a.created_at, 'retries', a.retries,
      'pasted', case when jsonb_typeof(a.answer) = 'object' and jsonb_typeof(a.answer->'pasted') = 'boolean' then a.answer->'pasted' else null end) order by s.created_at, s.token, a.created_at), '[]'::jsonb)
    into v_rows
    from public.home_answers a join public.home_students s on s.code = a.code and s.token = a.token
   where a.code = p_code;

  -- every browser that opened the test, also one that never answered (the gradebook lists it as "opened, nothing sent")
  select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(s.name, ''), 'student', left(s.token::text, 8), 'joined', s.created_at) order by s.created_at, s.token), '[]'::jsonb)
    into v_roster
    from public.home_students s
   where s.code = p_code;

  return jsonb_build_object(
    'title', t.title, 'set', t.set_id, 'closed', not public.home_is_open(t), 'closes_at', t.closes_at,
    'students', v_stud, 'started', v_started, 'finished', v_fin, 'scored', t.scored,
    'questions', v_qs, 'distribution', v_dist, 'rows', v_rows, 'roster', v_roster);
end;
$$;

revoke all on function public.home_stats(text, uuid) from public;
grant execute on function public.home_stats(text, uuid) to anon, authenticated;

-- Ask PostgREST to pick the new function up at once.
notify pgrst, 'reload schema';
