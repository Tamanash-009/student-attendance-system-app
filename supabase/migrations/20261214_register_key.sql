-- Run after checking for duplicate marks. Existing rows are never removed.
-- A duplicate stops this migration for manual review.
create unique index if not exists attendance_student_day
  on public.attendance_records ("studentId", date);
