-- Quaera Lab: nicknames in lesson voting (a top 3 on the results slide for an ungraded quiz).
--
-- WHAT IT IS: the phones may give a nickname instead of a student number. It is kept where the number was (lesson_students.number,
-- whose digits-only check is widened here to 1 to 20 characters), tied to the phone's random token, and goes with the room (24 h).
-- Two phones with the same nickname stay two rows: nothing is ever merged by name. Read only with the room's secret (lesson_scores).
-- The student-number path of 0007 (lesson_set_number) is not touched and still accepts numbers only.
--
-- NEEDS: 0007_lesson_student_number.sql run before.
-- HOW TO RUN: once, in the Supabase dashboard → SQL editor → paste the whole file → Run.
-- IT IS SAFE TO RE-RUN, and re-running 0007 afterwards does not undo it. Re-running changes no data.
-- Without this file the app still works: voting stays anonymous and the teacher screen says that nicknames need 0008.

alter table public.lesson_students drop constraint if exists lesson_students_number_check;
alter table public.lesson_students add constraint lesson_students_number_check
  check (char_length(number) between 1 and 20 and number = btrim(number));

-- A phone gives its nickname. 'ok' | 'locked' (it already voted under another name) | 'not_asked' | 'room_full' | 'unknown' | 'invalid'.
-- Control characters and runs of white space become one space, ends trimmed. Another nickname is taken only while the phone has
-- not answered anything here. The teacher's browser also calls it with nulls ('invalid') to learn that this file has been run.
create or replace function public.lesson_set_nickname(p_code text, p_token uuid, p_nickname text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_nickname, ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
  v_room public.lesson_rooms%rowtype;
  v_old  public.lesson_students%rowtype;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{5}$' or p_token is null or char_length(v_name) not between 1 and 20 then return 'invalid'; end if;
  delete from public.lesson_rooms where created_at < now() - interval '24 hours'; -- names go with their room after a day
  select * into v_room from public.lesson_rooms where code = p_code and created_at > now() - interval '24 hours';
  if not found then return 'unknown'; end if;
  if not v_room.ask_number then return 'not_asked'; end if;

  select * into v_old from public.lesson_students where room = p_code and token = p_token;
  if found then
    if v_old.number = v_name then return 'ok'; end if;
    if exists (select 1 from public.lesson_votes where room = p_code and token = p_token)
       or exists (select 1 from public.lesson_fill_answers where room = p_code and token = p_token) then
      return 'locked';
    end if;
    update public.lesson_students set number = v_name where room = p_code and token = p_token;
    return 'ok';
  end if;

  if (select count(*) from public.lesson_students where room = p_code) >= 300 then return 'room_full'; end if;
  insert into public.lesson_students (room, token, number) values (p_code, p_token, v_name)
    on conflict (room, token) do nothing; -- two taps at once: the first wins
  return 'ok';
end;
$$;

revoke all on function public.lesson_set_nickname(text, uuid, text) from public;
grant execute on function public.lesson_set_nickname(text, uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
