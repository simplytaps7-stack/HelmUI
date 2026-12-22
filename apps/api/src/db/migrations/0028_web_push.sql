-- 0028_web_push: browser push subscriptions (Web Push / VAPID) + once-only push marker on notifications.
CREATE TABLE IF NOT EXISTS "push_subscriptions" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "endpoint" text NOT NULL UNIQUE,
  "p256dh" varchar(200) NOT NULL,
  "auth" varchar(100) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "push_subscriptions_user_idx" ON "push_subscriptions" ("user_id");
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "pushed_at" timestamptz;
CREATE INDEX IF NOT EXISTS "notifications_unpushed_idx" ON "notifications" ("created_at") WHERE "pushed_at" IS NULL;
