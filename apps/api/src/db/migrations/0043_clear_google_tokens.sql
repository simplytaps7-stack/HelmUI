-- Google sign-in tokens are no longer kept (nothing reads them). Columns stay: other branches share this table.
UPDATE "auth_accounts" SET "access_token" = NULL, "refresh_token" = NULL, "token_expires_at" = NULL;
