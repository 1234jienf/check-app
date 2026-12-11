BEGIN;

-- Delegated staff use the same effective role as the original administrators.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_assistant boolean NOT NULL DEFAULT false;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_assistant_requires_staff;
ALTER TABLE public.users ADD CONSTRAINT users_assistant_requires_staff
  CHECK (NOT is_assistant OR (role IS NOT DISTINCT FROM 'teacher' AND approved IS TRUE));

CREATE SCHEMA IF NOT EXISTS check_staff;
REVOKE ALL ON SCHEMA check_staff FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA check_staff TO authenticated;

CREATE OR REPLACE FUNCTION check_staff.current_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.role FROM public.users u WHERE u.id = (SELECT auth.uid()) AND u.approved IS TRUE;
$$;

-- Replace the legacy self-referential users policy before enabling RLS.
-- Approved members still see names on questions and announcements.
DROP POLICY IF EXISTS "allow-teacher-read" ON public.users;
DROP POLICY IF EXISTS "Allow user insert" ON public.users;
DROP POLICY IF EXISTS check_member_read ON public.users;
CREATE POLICY check_member_read ON public.users FOR SELECT TO authenticated
USING (id = (SELECT auth.uid()) OR (SELECT check_staff.current_role()) = 'teacher'
  OR (approved IS TRUE AND (SELECT check_staff.current_role()) = 'student'));
DROP POLICY IF EXISTS check_student_signup ON public.users;
CREATE POLICY check_student_signup ON public.users FOR INSERT TO authenticated
WITH CHECK (id = (SELECT auth.uid()) AND role = 'student' AND approved IS FALSE AND NOT is_assistant);
DROP POLICY IF EXISTS check_staff_edit_student ON public.users;
CREATE POLICY check_staff_edit_student ON public.users FOR UPDATE TO authenticated
USING (role = 'student' AND (SELECT check_staff.current_role()) = 'teacher')
WITH CHECK (role = 'student' AND NOT is_assistant AND (SELECT check_staff.current_role()) = 'teacher');
DROP POLICY IF EXISTS check_staff_delete_student ON public.users;
CREATE POLICY check_staff_delete_student ON public.users FOR DELETE TO authenticated
USING (role = 'student' AND (SELECT check_staff.current_role()) = 'teacher');

REVOKE ALL ON public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.users TO authenticated;
GRANT UPDATE (approved, subjects, academy) ON public.users TO authenticated;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Use Auth's actual sign-in address to resolve an account. No member list is
-- disclosed to callers without current staff access.
CREATE OR REPLACE FUNCTION check_staff.find_assistants(p_email text)
RETURNS TABLE (id uuid, name text, email text, account_type text, is_self boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF check_staff.current_role() IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION '관리자 권한이 필요합니다.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT u.id, u.name, a.email::text,
    CASE WHEN u.is_assistant THEN 'assistant' WHEN u.role = 'teacher' THEN 'teacher'
         WHEN u.approved THEN 'student' ELSE 'pending' END, u.id = auth.uid()
  FROM public.users u JOIN auth.users a ON a.id = u.id
  WHERE u.role IN ('teacher','student')
    AND ((p_email IS NULL AND u.is_assistant) OR lower(a.email) = lower(trim(p_email)))
  ORDER BY u.name, a.email;
END;
$$;
CREATE OR REPLACE FUNCTION public.find_check_assistants(p_email text DEFAULT NULL)
RETURNS TABLE (id uuid, name text, email text, account_type text, is_self boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT * FROM check_staff.find_assistants(p_email); $$;

CREATE OR REPLACE FUNCTION check_staff.set_assistant(p_user_id uuid, p_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  target public.users%ROWTYPE;
BEGIN
  IF check_staff.current_role() IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION '관리자 권한이 필요합니다.' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_enabled IS NULL OR p_user_id = actor THEN
    RAISE EXCEPTION '다른 회원의 계정을 선택해 주세요.' USING ERRCODE = '22023';
  END IF;
  -- Lock in a consistent order, then verify the actor is still staff.
  PERFORM u.id FROM public.users u WHERE u.id IN (actor,p_user_id) ORDER BY u.id FOR UPDATE;
  IF check_staff.current_role() IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION '관리자 권한이 필요합니다.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO target FROM public.users WHERE id = p_user_id;
  IF NOT FOUND OR target.role IS NULL OR target.role NOT IN ('student','teacher')
     OR (target.role = 'teacher' AND NOT target.is_assistant) THEN
    RAISE EXCEPTION '학생 또는 조교 계정만 변경할 수 있습니다.' USING ERRCODE = '22023';
  END IF;
  IF target.is_assistant = p_enabled THEN RETURN; END IF;
  UPDATE public.users SET role = CASE WHEN p_enabled THEN 'teacher' ELSE 'student' END,
    approved = true, is_assistant = p_enabled WHERE id = p_user_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.set_check_assistant(p_user_id uuid, p_enabled boolean)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$ SELECT check_staff.set_assistant(p_user_id,p_enabled); $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA check_staff FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA check_staff TO authenticated;
REVOKE ALL ON FUNCTION public.find_check_assistants(text), public.set_check_assistant(uuid,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_check_assistants(text), public.set_check_assistant(uuid,boolean)
  TO authenticated;

-- Staff share teaching content. Personal read receipts and vocabulary notes
-- remain scoped to their owner. Existing student policies are preserved.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['english_vocabulary','english_sentence_examples','english_passage_analysis',
    'teacher_homework','teacher_comments','announcements','daily_homework_teacher_checks']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS check_shared_staff_management ON public.%I', t);
    EXECUTE format('CREATE POLICY check_shared_staff_management ON public.%I FOR ALL TO authenticated
      USING ((SELECT check_staff.current_role()) = %L) WITH CHECK ((SELECT check_staff.current_role()) = %L)',
      t,'teacher','teacher');
  END LOOP;
END;
$$;
DROP POLICY IF EXISTS check_staff_resolve_question ON public.questions;
CREATE POLICY check_staff_resolve_question ON public.questions FOR UPDATE TO authenticated
USING ((SELECT check_staff.current_role()) = 'teacher') WITH CHECK ((SELECT check_staff.current_role()) = 'teacher');

NOTIFY pgrst, 'reload schema';
COMMIT;
