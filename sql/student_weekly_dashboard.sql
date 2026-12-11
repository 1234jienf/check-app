BEGIN;

-- Keep historical school exams distinct from new quizzes.
ALTER TABLE public.student_exam_marks DROP CONSTRAINT IF EXISTS student_exam_marks_kind_check;
ALTER TABLE public.student_exam_marks ADD CONSTRAINT student_exam_marks_kind_check
  CHECK (kind IN ('mock','quiz','school'));

CREATE TABLE IF NOT EXISTS public.student_weekly_goals (
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
  university text CHECK (length(university) BETWEEN 1 AND 100),
  target_grade smallint CHECK (target_grade BETWEEN 1 AND 9),
  current_grade smallint CHECK (current_grade BETWEEN 1 AND 9),
  PRIMARY KEY (student_id,week_start)
);
CREATE TABLE IF NOT EXISTS public.student_weekly_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  observed_on date NOT NULL,
  note text NOT NULL CHECK (length(trim(note)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_observation_history_idx
  ON public.student_weekly_observations(student_id,observed_on DESC,created_at DESC,id DESC);

ALTER TABLE public.student_weekly_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_weekly_observations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_weekly_goals,public.student_weekly_observations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.student_weekly_goals,public.student_weekly_observations TO authenticated;
GRANT UPDATE ON public.student_weekly_goals TO authenticated;

DROP POLICY IF EXISTS staff_read ON public.student_weekly_goals;
CREATE POLICY staff_read ON public.student_weekly_goals FOR SELECT TO authenticated
  USING ((SELECT check_staff.current_role()) = 'teacher');
DROP POLICY IF EXISTS staff_insert ON public.student_weekly_goals;
CREATE POLICY staff_insert ON public.student_weekly_goals FOR INSERT TO authenticated
  WITH CHECK ((SELECT check_staff.current_role()) = 'teacher'
    AND EXISTS (SELECT 1 FROM public.users s WHERE s.id = student_id AND s.role = 'student'));
DROP POLICY IF EXISTS staff_update ON public.student_weekly_goals;
CREATE POLICY staff_update ON public.student_weekly_goals FOR UPDATE TO authenticated
  USING ((SELECT check_staff.current_role()) = 'teacher')
  WITH CHECK ((SELECT check_staff.current_role()) = 'teacher'
    AND EXISTS (SELECT 1 FROM public.users s WHERE s.id = student_id AND s.role = 'student'));
DROP POLICY IF EXISTS staff_read ON public.student_weekly_observations;
CREATE POLICY staff_read ON public.student_weekly_observations FOR SELECT TO authenticated
  USING ((SELECT check_staff.current_role()) = 'teacher');
DROP POLICY IF EXISTS staff_insert ON public.student_weekly_observations;
CREATE POLICY staff_insert ON public.student_weekly_observations FOR INSERT TO authenticated
  WITH CHECK ((SELECT check_staff.current_role()) = 'teacher' AND author_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.users s WHERE s.id = student_id AND s.role = 'student'));

CREATE OR REPLACE FUNCTION public.student_weekly_homework(p_student_id uuid, p_week_start date)
RETURNS TABLE (subject text, assigned bigint, completed bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT h.subject,
         count(*), count(*) FILTER (WHERE c.is_completed)
  FROM public.users s
  JOIN public.teacher_homework h ON (
    (h.student_ids IS NULL AND h.subject = ANY(coalesce(s.subjects, ARRAY['korean']::text[]))
      AND h.homework_date >= ((s.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul')::date)
    OR s.id = ANY(h.student_ids)
  )
  CROSS JOIN LATERAL (VALUES
    ('korean',  h.subject = 'korean' AND nullif(trim(h.content),'') IS NOT NULL),
    ('vocab',   h.subject = 'english' AND h.vocabulary_id IS NOT NULL),
    ('sentence',h.subject = 'english' AND h.sentence_example_id IS NOT NULL),
    ('passage', h.subject = 'english' AND h.passage_analysis_id IS NOT NULL)
  ) task(kind, applicable)
  LEFT JOIN public.daily_homework_teacher_checks c ON c.teacher_homework_id = h.id
    AND c.student_id = s.id AND c.task_type = task.kind
  WHERE s.id = p_student_id AND s.role = 'student' AND task.applicable
    AND extract(isodow FROM p_week_start) = 1
    AND h.homework_date BETWEEN p_week_start AND p_week_start + 6
    AND (SELECT check_staff.current_role()) = 'teacher'
  GROUP BY 1 ORDER BY 1;
$$;

REVOKE ALL ON FUNCTION public.student_weekly_homework(uuid,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.student_weekly_homework(uuid,date) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
