-- Temporary: let the database call send-push once to confirm it can read the VAPID_PRIVATE_KEY secret.
create extension if not exists pg_net with schema extensions;
