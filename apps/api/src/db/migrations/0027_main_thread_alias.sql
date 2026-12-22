UPDATE "thread_messages" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "chat_runs" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "ai_usage" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "browser_sessions" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "computer_sessions" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "choice_selections" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "message_attachments" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "mail_drafts" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "mail_messages" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;--> statement-breakpoint
UPDATE "agent_runs" x SET "thread_id" = t."id" FROM "threads" t WHERE x."thread_id" = 'main' AND t."user_id" = x."user_id" AND t."is_main" = true;
