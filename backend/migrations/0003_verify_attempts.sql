ALTER TABLE auth_challenges
ADD COLUMN verify_attempts INTEGER NOT NULL DEFAULT 0;
