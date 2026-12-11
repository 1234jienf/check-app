BEGIN;

-- Uses the staff check installed by assistant_access.sql.
CREATE TABLE IF NOT EXISTS public.student_exam_marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  exam_date date NOT NULL,
  subject text NOT NULL CHECK (subject IN ('korean','english')),
  kind text NOT NULL CHECK (kind IN ('mock','school')),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  score numeric(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.student_parent_consultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  consulted_on date NOT NULL,
  note text NOT NULL CHECK (length(trim(note)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_exam_marks_history_idx
  ON public.student_exam_marks(student_id, exam_date DESC, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS student_parent_consultations_history_idx
  ON public.student_parent_consultations(student_id, consulted_on DESC, created_at DESC, id DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['student_exam_marks','student_parent_consultations'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated',t);
    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO authenticated',t);
    EXECUTE format('DROP POLICY IF EXISTS staff_read_history ON public.%I',t);
    EXECUTE format('CREATE POLICY staff_read_history ON public.%I FOR SELECT TO authenticated
      USING ((SELECT check_staff.current_role()) = %L)',t,'teacher');
    EXECUTE format('DROP POLICY IF EXISTS staff_add_history ON public.%I',t);
    EXECUTE format('CREATE POLICY staff_add_history ON public.%I FOR INSERT TO authenticated
      WITH CHECK ((SELECT check_staff.current_role()) = %L AND author_id = (SELECT auth.uid())
        AND EXISTS (SELECT 1 FROM public.users s WHERE s.id = student_id AND s.role = %L))',t,'teacher','student');
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.student_homework_history(p_student_id uuid)
RETURNS TABLE (month_start date, subject text, assigned bigint, completed bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT date_trunc('month', h.homework_date::timestamp)::date, h.subject,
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
    AND h.homework_date <= (now() AT TIME ZONE 'Asia/Seoul')::date
    AND (SELECT check_staff.current_role()) = 'teacher'
  GROUP BY 1, 2 ORDER BY 1 DESC, 2;
$$;

CREATE OR REPLACE FUNCTION public.student_score_history(p_student_id uuid)
RETURNS TABLE (id uuid, exam_date date, subject text, kind text, title text,
               score numeric, change numeric, created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  WITH scores AS (
    SELECT m.id, m.exam_date, m.subject, m.kind, m.title, m.score, m.created_at
      FROM public.student_exam_marks m WHERE m.student_id = p_student_id
    UNION ALL
    SELECT t.id,t.test_date,'english','vocab',coalesce(v.title,'단어 시험'),t.score,t.created_at
      FROM public.daily_vocabulary_test t LEFT JOIN public.english_vocabulary v ON v.id = t.vocabulary_id
      WHERE t.student_id = p_student_id
    UNION ALL
    SELECT t.id,t.test_date,'english','sentence',coalesce(v.title,'구문 시험'),t.teacher_score,t.created_at
      FROM public.daily_sentence_test t LEFT JOIN public.english_sentence_examples v ON v.id = t.sentence_example_id
      WHERE t.student_id = p_student_id
    UNION ALL
    SELECT t.id,t.test_date,'english','passage',coalesce(v.title,'지문 시험'),t.teacher_score,t.created_at
      FROM public.daily_passage_test t LEFT JOIN public.english_passage_analysis v ON v.id = t.passage_analysis_id
      WHERE t.student_id = p_student_id
  ), graded AS (
    SELECT s.id,s.kind,s.score - lag(s.score) OVER (
      PARTITION BY s.subject,s.kind ORDER BY s.exam_date,s.created_at,s.id
    ) AS change FROM scores s WHERE s.score IS NOT NULL
  )
  SELECT s.id,s.exam_date,s.subject,s.kind,s.title,s.score,g.change,s.created_at
    FROM scores s LEFT JOIN graded g USING (kind,id)
    WHERE (SELECT check_staff.current_role()) = 'teacher'
    ORDER BY s.exam_date DESC,s.created_at DESC,s.kind,s.id DESC;
$$;
REVOKE ALL ON FUNCTION public.student_homework_history(uuid),public.student_score_history(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.student_homework_history(uuid),public.student_score_history(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
