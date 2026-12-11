BEGIN;
-- The identity of an alert is the student/passage pair, across paragraphs, revisions and attempts.
CREATE TABLE IF NOT EXISTS public.passage_submission_alerts (
  alert_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES public.passages(id) ON DELETE CASCADE,
  submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(student_id,passage_id)
);
CREATE INDEX IF NOT EXISTS passage_alerts_recent ON public.passage_submission_alerts(submitted_at DESC,alert_id DESC);
ALTER TABLE public.passage_submission_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.passage_submission_alerts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.passage_submission_alerts TO authenticated;
DROP POLICY IF EXISTS staff_inbox ON public.passage_submission_alerts;
CREATE POLICY staff_inbox ON public.passage_submission_alerts FOR SELECT TO authenticated
  USING ((SELECT check_staff.current_role()) = 'teacher');

CREATE OR REPLACE FUNCTION check_staff.capture_passage_alert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  student uuid := auth.uid();
  passage uuid;
BEGIN
  IF student IS NULL OR check_staff.current_role() IS DISTINCT FROM 'student' THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME = 'student_feedback' THEN
    IF NEW.student_id IS DISTINCT FROM student OR nullif(btrim(NEW.feedback_text),'') IS NULL THEN RETURN NULL; END IF;
    IF TG_OP = 'UPDATE' AND NEW.feedback_text IS NOT DISTINCT FROM OLD.feedback_text THEN RETURN NULL; END IF;
    SELECT s.passage_id INTO passage FROM public.student_checkpoint_record s
      WHERE s.id=NEW.student_submission_id AND s.user_id=student;
  ELSE
    -- save_passage_feedback can create an empty parent before saving the student's text.
    IF NEW.user_id IS DISTINCT FROM student OR NEW.category IS NOT DISTINCT FROM '피드백' THEN RETURN NULL; END IF;
    IF TG_OP = 'UPDATE' AND
      ROW(NEW.checkpoint_text,NEW.reason,NEW.answer,NEW.checked,NEW.highlighted_text,NEW.attempt_number,NEW.paragraph,NEW.category)
      IS NOT DISTINCT FROM
      ROW(OLD.checkpoint_text,OLD.reason,OLD.answer,OLD.checked,OLD.highlighted_text,OLD.attempt_number,OLD.paragraph,OLD.category)
      THEN RETURN NULL; END IF;
    passage := NEW.passage_id;
  END IF;
  IF passage IS NOT NULL THEN
    INSERT INTO public.passage_submission_alerts(student_id,passage_id) VALUES(student,passage)
    ON CONFLICT (student_id,passage_id) DO NOTHING;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION check_staff.capture_passage_alert() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS capture_checkpoint_alert ON public.student_checkpoint_record;
CREATE TRIGGER capture_checkpoint_alert AFTER INSERT OR UPDATE OF checkpoint_text,reason,answer,checked,highlighted_text,attempt_number,paragraph,category
  ON public.student_checkpoint_record FOR EACH ROW EXECUTE FUNCTION check_staff.capture_passage_alert();
DROP TRIGGER IF EXISTS capture_feedback_alert ON public.student_feedback;
CREATE TRIGGER capture_feedback_alert AFTER INSERT OR UPDATE OF feedback_text
  ON public.student_feedback FOR EACH ROW EXECUTE FUNCTION check_staff.capture_passage_alert();

-- Migrate the previous inbox only once. Reruns must not reinterpret newer saves or read receipts.
CREATE TEMP TABLE passage_inbox_carryover (
  student_id uuid, passage_id uuid, stamp timestamptz, old_kind text, old_id text
) ON COMMIT DROP;
DO $$
BEGIN
  IF to_regprocedure('public.unread_passage_alerts()') IS NOT NULL THEN RETURN; END IF;
  IF to_regclass('public.checkpoint_submission_alerts') IS NOT NULL THEN
    INSERT INTO pg_temp.passage_inbox_carryover
      SELECT s.user_id,s.passage_id,a.submitted_at,a.kind,a.revision
      FROM public.checkpoint_submission_alerts a JOIN public.student_checkpoint_record s ON s.id=a.submission_id
      WHERE s.passage_id IS NOT NULL AND s.user_id IS NOT NULL;
  ELSE
    INSERT INTO pg_temp.passage_inbox_carryover
      SELECT s.user_id,s.passage_id,s.created_at AT TIME ZONE 'UTC','new_checkpoint',
        concat('new_checkpoint_',s.user_id,'_',s.passage_id,'_',coalesce(s.attempt_number,1))
      FROM public.student_checkpoint_record s JOIN public.users u ON u.id=s.user_id AND u.role='student'
      WHERE s.passage_id IS NOT NULL AND s.category IS DISTINCT FROM '피드백'
        AND s.created_at >= (now() AT TIME ZONE 'UTC') - interval '24 hours'
      UNION ALL
      SELECT s.user_id,s.passage_id,f.created_at,'student_feedback',concat('student_feedback_',s.user_id)
      FROM public.student_feedback f JOIN public.student_checkpoint_record s ON s.id=f.student_submission_id AND s.user_id=f.student_id
      WHERE s.passage_id IS NOT NULL AND f.teacher_viewed=false AND f.created_at >= now()-interval '24 hours';
  END IF;
END $$;
INSERT INTO public.passage_submission_alerts(student_id,passage_id,submitted_at)
  SELECT student_id,passage_id,min(stamp) FROM pg_temp.passage_inbox_carryover GROUP BY 1,2
  ON CONFLICT (student_id,passage_id) DO NOTHING;
-- Retain a teacher's read status if they already acknowledged every previous item for this passage.
WITH acknowledged AS (
  SELECT DISTINCT r.teacher_id,c.student_id,c.passage_id FROM pg_temp.passage_inbox_carryover c
  JOIN public.notification_read r ON r.notification_type=c.old_kind AND r.notification_id=c.old_id
)
INSERT INTO public.notification_read(teacher_id,notification_type,notification_id)
SELECT k.teacher_id,'passage_submission',a.alert_id::text FROM acknowledged k
JOIN public.passage_submission_alerts a USING(student_id,passage_id)
WHERE NOT EXISTS (SELECT 1 FROM pg_temp.passage_inbox_carryover c
  WHERE c.student_id=k.student_id AND c.passage_id=k.passage_id AND NOT EXISTS (
    SELECT 1 FROM public.notification_read r WHERE r.teacher_id=k.teacher_id AND r.notification_type=c.old_kind AND r.notification_id=c.old_id))
ON CONFLICT (teacher_id,notification_type,notification_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.unread_passage_alerts()
RETURNS TABLE(alert_id uuid,submitted_at timestamptz,student_id uuid,student_name text,passage_id uuid,passage_title text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT a.alert_id,a.submitted_at,a.student_id,u.name::text,a.passage_id,p.title::text
  FROM public.passage_submission_alerts a JOIN public.users u ON u.id=a.student_id
  JOIN public.passages p ON p.id=a.passage_id
  WHERE (SELECT check_staff.current_role())='teacher'
    AND NOT EXISTS (SELECT 1 FROM public.notification_read r WHERE r.teacher_id=(SELECT auth.uid())
      AND r.notification_type='passage_submission' AND r.notification_id=a.alert_id::text)
  ORDER BY a.submitted_at DESC,a.alert_id DESC;
$$;
REVOKE ALL ON FUNCTION public.unread_passage_alerts() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.unread_passage_alerts() TO authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime' AND NOT puballtables)
    AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='passage_submission_alerts') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.passage_submission_alerts;
  END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
