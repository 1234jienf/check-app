-- 기존 지문의 본문과 문단별 기록은 그대로 두고, 새로 쓰는 문학 기록만 구별합니다.
BEGIN;
ALTER TABLE public.checkpoints ADD COLUMN IF NOT EXISTS grouped_paragraph boolean NOT NULL DEFAULT false;
ALTER TABLE public.student_checkpoint_record ADD COLUMN IF NOT EXISTS grouped_paragraph boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.passage_vocabulary_notes (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES public.passages(id) ON DELETE CASCADE,
  words text NOT NULL,
  PRIMARY KEY (user_id, passage_id)
);
ALTER TABLE public.passage_vocabulary_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.passage_vocabulary_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.passage_vocabulary_notes TO authenticated;

DROP POLICY IF EXISTS own_vocabulary_notes ON public.passage_vocabulary_notes;
CREATE POLICY own_vocabulary_notes ON public.passage_vocabulary_notes TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.save_passage_feedback(
  p_passage_id uuid,
  p_paragraph integer,
  p_text text,
  p_grouped boolean
)
RETURNS public.student_checkpoint_record
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  student uuid := auth.uid();
  entry public.student_checkpoint_record;
BEGIN
  IF student IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;
  IF p_paragraph IS NULL OR p_paragraph < 1 OR nullif(btrim(p_text), '') IS NULL THEN
    RAISE EXCEPTION '문단과 피드백 내용을 확인해 주세요.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.passages WHERE id = p_passage_id) THEN
    RAISE EXCEPTION '지문을 찾을 수 없습니다.';
  END IF;

  -- 같은 학생의 같은 문단에 동시에 저장하거나 재시도해도 하나의 기록을 사용합니다.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    student::text || '/' || p_passage_id::text || '/' || p_paragraph::text || '/' || p_grouped::text, 0));

  SELECT s.* INTO entry FROM public.student_checkpoint_record s
  LEFT JOIN public.student_feedback f ON f.student_submission_id = s.id AND f.student_id = student
  WHERE s.user_id = student AND s.passage_id = p_passage_id AND s.paragraph = p_paragraph AND s.grouped_paragraph = p_grouped
  ORDER BY (s.category IS NOT DISTINCT FROM '피드백') DESC, (f.student_submission_id IS NOT NULL) DESC,
           s.attempt_number DESC NULLS LAST, s.created_at DESC NULLS LAST, s.id ASC
  LIMIT 1;

  IF entry.id IS NULL THEN
    INSERT INTO public.student_checkpoint_record
      (user_id, passage_id, paragraph, attempt_number, category, checkpoint_text, grouped_paragraph)
    VALUES (student, p_passage_id, p_paragraph, 1, '피드백', '', p_grouped)
    RETURNING * INTO entry;
  END IF;
  INSERT INTO public.student_feedback AS f (student_submission_id, student_id, feedback_text, teacher_viewed)
  VALUES (entry.id, student, btrim(p_text), false)
  ON CONFLICT (student_submission_id) DO UPDATE
    SET feedback_text = excluded.feedback_text, teacher_viewed = false
    WHERE f.student_id = student AND f.feedback_text IS DISTINCT FROM excluded.feedback_text;
  IF NOT EXISTS (SELECT 1 FROM public.student_feedback f
      WHERE f.student_submission_id = entry.id AND f.student_id = student AND f.feedback_text = btrim(p_text)) THEN
    RAISE EXCEPTION '피드백을 저장하지 못했습니다.';
  END IF;
  RETURN entry;
END;
$function$;
REVOKE ALL ON FUNCTION public.save_passage_feedback(uuid, integer, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_passage_feedback(uuid, integer, text, boolean) TO authenticated;

-- 이전 화면과 비문학은 기존 3개 인자의 호출을 계속 사용합니다.
CREATE OR REPLACE FUNCTION public.save_passage_feedback(p_passage_id uuid, p_paragraph integer, p_text text)
RETURNS public.student_checkpoint_record
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$ SELECT * FROM public.save_passage_feedback(p_passage_id, p_paragraph, p_text, false) $$;
REVOKE ALL ON FUNCTION public.save_passage_feedback(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_passage_feedback(uuid, integer, text) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
SELECT '문학 문단·어휘 저장 준비 완료' AS "결과";
