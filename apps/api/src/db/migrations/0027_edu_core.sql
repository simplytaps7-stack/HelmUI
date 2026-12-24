CREATE TABLE IF NOT EXISTS "edu_staff" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(200) NOT NULL,
  "email" varchar(320) NOT NULL,
  "access" varchar(16) NOT NULL DEFAULT 'assistant',
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "edu_staff_owner_email_idx" ON "edu_staff" ("user_id", "email");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_staff_email_idx" ON "edu_staff" ("email");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_classes" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(200) NOT NULL,
  "subject" varchar(120) NOT NULL DEFAULT '',
  "grade" varchar(60) NOT NULL DEFAULT '',
  "section" varchar(60) NOT NULL DEFAULT '',
  "room" varchar(120) NOT NULL DEFAULT '',
  "description" text NOT NULL DEFAULT '',
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "schedule" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "starts_on" date,
  "ends_on" date,
  "staff_id" varchar(64) REFERENCES "edu_staff"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_classes_user_status_idx" ON "edu_classes" ("user_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_students" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(200) NOT NULL,
  "email" varchar(320) NOT NULL DEFAULT '',
  "guardian_name" varchar(200) NOT NULL DEFAULT '',
  "guardian_email" varchar(320) NOT NULL DEFAULT '',
  "phone" varchar(40) NOT NULL DEFAULT '',
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "contact_consent" varchar(16) NOT NULL DEFAULT 'unknown',
  "notes" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "edu_students_owner_email_idx" ON "edu_students" ("user_id", "email") WHERE "email" <> '';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_students_email_idx" ON "edu_students" ("email");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_enrollments" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "class_id" varchar(64) NOT NULL REFERENCES "edu_classes"("id") ON DELETE CASCADE,
  "student_id" varchar(64) NOT NULL REFERENCES "edu_students"("id") ON DELETE CASCADE,
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "reason" varchar(300) NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "edu_enrollments_class_student_idx" ON "edu_enrollments" ("class_id", "student_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_enrollments_student_idx" ON "edu_enrollments" ("student_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_sessions" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "class_id" varchar(64) NOT NULL REFERENCES "edu_classes"("id") ON DELETE CASCADE,
  "starts_at" timestamptz NOT NULL,
  "ends_at" timestamptz NOT NULL,
  "type" varchar(16) NOT NULL DEFAULT 'regular',
  "status" varchar(16) NOT NULL DEFAULT 'scheduled',
  "topic" varchar(300) NOT NULL DEFAULT '',
  "plan" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "edu_sessions_class_start_idx" ON "edu_sessions" ("class_id", "starts_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_sessions_start_idx" ON "edu_sessions" ("starts_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_assignments" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "class_id" varchar(64) NOT NULL REFERENCES "edu_classes"("id") ON DELETE CASCADE,
  "title" varchar(300) NOT NULL,
  "instructions" text NOT NULL DEFAULT '',
  "points" integer NOT NULL DEFAULT 100,
  "due_at" timestamptz,
  "status" varchar(16) NOT NULL DEFAULT 'draft',
  "published_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_assignments_class_status_idx" ON "edu_assignments" ("class_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_assignments_due_idx" ON "edu_assignments" ("due_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_submissions" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "assignment_id" varchar(64) NOT NULL REFERENCES "edu_assignments"("id") ON DELETE CASCADE,
  "student_id" varchar(64) NOT NULL REFERENCES "edu_students"("id") ON DELETE CASCADE,
  "status" varchar(16) NOT NULL DEFAULT 'assigned',
  "content" text NOT NULL DEFAULT '',
  "submitted_at" timestamptz,
  "score" integer,
  "feedback_draft" text NOT NULL DEFAULT '',
  "feedback" text NOT NULL DEFAULT '',
  "released_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "edu_submissions_assignment_student_idx" ON "edu_submissions" ("assignment_id", "student_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_submissions_user_status_idx" ON "edu_submissions" ("user_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_submissions_student_idx" ON "edu_submissions" ("student_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_attendance" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "session_id" varchar(64) NOT NULL REFERENCES "edu_sessions"("id") ON DELETE CASCADE,
  "student_id" varchar(64) NOT NULL REFERENCES "edu_students"("id") ON DELETE CASCADE,
  "status" varchar(16) NOT NULL,
  "note" varchar(300) NOT NULL DEFAULT '',
  "marked_by" varchar(64) NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "edu_attendance_session_student_idx" ON "edu_attendance" ("session_id", "student_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_attendance_student_idx" ON "edu_attendance" ("student_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_records" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "kind" varchar(32) NOT NULL,
  "title" varchar(300) NOT NULL,
  "status" varchar(16) NOT NULL DEFAULT 'open',
  "due_at" timestamptz,
  "class_id" varchar(64) REFERENCES "edu_classes"("id") ON DELETE SET NULL,
  "student_id" varchar(64) REFERENCES "edu_students"("id") ON DELETE SET NULL,
  "data" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_records_user_kind_idx" ON "edu_records" ("user_id", "kind", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "edu_records_due_idx" ON "edu_records" ("due_at");
