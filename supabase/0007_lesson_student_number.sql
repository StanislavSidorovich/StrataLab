-- Quaera Lab: student numbers in lesson voting (an extra point for a good quiz result; teacher's choice, off by default).
--
-- WHAT IT IS: the teacher may tick "Ask for student number" when starting phone voting. Then each phone gives its NOVA student number
-- (8 digits starting with 20, e.g. 20260259) once, before the first question, and the teacher can download a scores CSV on the
-- results slide. Only the number is kept (no name), tied to the phone's random token, and it goes with the room: rooms live 24 h.
-- The number is personal data, so: it is readable only with the room's secret (the teacher's browser holds it, 0001), never by
-- a phone; the table is closed like the others (row level security on, no policies, no grants), reachable only through functions.
--
-- NEEDS: 0001_lesson_voting.sql and 0003_lesson_fill.sql run before (it reads lesson_votes and lesson_fill_answers).
-- HOW TO RUN: once, in the Supabase dashboard → SQL editor → paste the whole file → Run.
-- IT IS SAFE TO RE-RUN: `add column if not exists`, `create … if not exists`, `create or replace function`. Re-running changes no data.
-- Without this file the app still works: voting stays anonymous and the teacher screen says that numbers need 0007.

alter table public.lesson_rooms  add column if not exists ask_number boolean not null default false;
-- when a question was revealed: a phone that joined after that did not see it (its step is blank, not wrong)
alter table public.lesson_closed add column if not exists closed_at timestamptz not null default now();

-- one row per phone per room: the number it gave and when it first gave one
create table if not exists public.lesson_students (
  room      text not null references public.lesson_rooms (code) on delete cascade,
  token     uuid not null,
  number    text not null check (number ~ '^20[0-9]{6}$'),
  joined_at timestamptz not null default now(),
  primary key (room, token)
);

alter table public.lesson_students enable row level security;
revoke all on public.lesson_students from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------- functions

-- The teacher turns the question on (or off) for a room. 'ok' | 'unknown' | 'invalid'.
create or replace function public.lesson_set_ask_number(p_code text, p_secret uuid, p_ask boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_secret is null or p_ask is null then return 'invalid'; end if;
  update public.lesson_rooms set ask_number = p_ask
    where code = p_code and secret = p_secret and created_at > now() - interval '24 hours';
  return case when found then 'ok' else 'unknown' end; -- a wrong secret looks like a wrong code
end;
$$;

-- A phone gives its number. 'ok' | 'locked' (it already voted with another number) | 'not_asked' | 'room_full' | 'unknown' | 'invalid'.
-- Spaces are dropped. The same number again is 'ok'. Another number is taken only while the phone has not answered anything here.
create or replace function public.lesson_set_number(p_code text, p_token uuid, p_number text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_number text := regexp_replace(coalesce(p_number, ''), '\s', '', 'g');
  v_room   public.lesson_rooms%rowtype;
  v_old    public.lesson_students%rowtype;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_token is null or v_number !~ '^20[0-9]{6}$' then return 'invalid'; end if;
  delete from public.lesson_rooms where created_at < now() - interval '24 hours'; -- numbers go with their room after a day
  select * into v_room from public.lesson_rooms where code = p_code and created_at > now() - interval '24 hours';
  if not found then return 'unknown'; end if;
  if not v_room.ask_number then return 'not_asked'; end if;

  select * into v_old from public.lesson_students where room = p_code and token = p_token;
  if found then
    if v_old.number = v_number then return 'ok'; end if;
    if exists (select 1 from public.lesson_votes where room = p_code and token = p_token)
       or exists (select 1 from public.lesson_fill_answers where room = p_code and token = p_token) then
      return 'locked';
    end if;
    update public.lesson_students set number = v_number where room = p_code and token = p_token;
    return 'ok';
  end if;

  if (select count(*) from public.lesson_students where room = p_code) >= 300 then return 'room_full'; end if;
  insert into public.lesson_students (room, token, number) values (p_code, p_token, v_number)
    on conflict (room, token) do nothing; -- two taps at once: the first wins
  return 'ok';
end;
$$;

-- The teacher's scores read: every phone that gave a number, with its answers and the times of the reveals. null for an unknown room
-- or a wrong secret. The browser scores it against the plan's answer key (src/core/lessonScores.ts); the server keeps no key.
-- No tokens leave: a phone is a running number here.
create or replace function public.lesson_scores(p_code text, p_secret uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.lesson_rooms%rowtype;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_secret is null then return null; end if;
  select * into v_room from public.lesson_rooms where code = p_code and secret = p_secret and created_at > now() - interval '24 hours';
  if not found then return null; end if;
  return jsonb_build_object(
    'ask_number', v_room.ask_number,
    'closed', coalesce((select jsonb_agg(jsonb_build_object('q', c.q_key, 'at', c.closed_at) order by c.closed_at)
                          from public.lesson_closed c where c.room = p_code), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
               'device', s.n,
               'number', s.number,
               'joined', s.joined_at,
               'votes', coalesce((select jsonb_agg(jsonb_build_object('q', v.q_key, 'a', v.letter, 'at', v.updated_at))
                                    from public.lesson_votes v where v.room = p_code and v.token = s.token), '[]'::jsonb),
               'fills', coalesce((select jsonb_agg(jsonb_build_object('q', f.q_key, 'a', to_jsonb(f.answers), 'at', f.updated_at))
                                    from public.lesson_fill_answers f where f.room = p_code and f.token = s.token), '[]'::jsonb)
             ) order by s.n)
        from (select st.*, row_number() over (order by st.joined_at, st.token) as n
                from public.lesson_students st where st.room = p_code) s
    ), '[]'::jsonb)
  );
end;
$$;

-- lesson_room_state as in 0001, plus `ask_number`, so a phone knows to ask before the first question.
create or replace function public.lesson_room_state(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.lesson_rooms%rowtype;
  v_a int := 0; v_b int := 0; v_c int := 0; v_d int := 0;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' then return null; end if;
  select * into v_room from public.lesson_rooms where code = p_code and created_at > now() - interval '24 hours';
  if not found then return null; end if;
  if v_room.q_key is not null then
    select count(*) filter (where letter = 'A'), count(*) filter (where letter = 'B'),
           count(*) filter (where letter = 'C'), count(*) filter (where letter = 'D')
      into v_a, v_b, v_c, v_d
      from public.lesson_votes where room = p_code and q_key = v_room.q_key;
  end if;
  return jsonb_build_object(
    'q_key', v_room.q_key,
    'q_label', v_room.q_label,
    'open', v_room.q_key is not null and v_room.q_open,
    'counts', jsonb_build_object('A', v_a, 'B', v_b, 'C', v_c, 'D', v_d),
    'total', v_a + v_b + v_c + v_d,
    'ask_number', v_room.ask_number
  );
end;
$$;

revoke all on function public.lesson_set_ask_number(text, uuid, boolean) from public;
revoke all on function public.lesson_set_number(text, uuid, text) from public;
revoke all on function public.lesson_scores(text, uuid) from public;
revoke all on function public.lesson_room_state(text) from public;
grant execute on function public.lesson_set_ask_number(text, uuid, boolean) to anon, authenticated;
grant execute on function public.lesson_set_number(text, uuid, text) to anon, authenticated;
grant execute on function public.lesson_scores(text, uuid) to anon, authenticated;
grant execute on function public.lesson_room_state(text) to anon, authenticated;

notify pgrst, 'reload schema';
