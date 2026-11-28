-- Probe done (send-push answered 401 "Not signed in", i.e. past the secret check). Remove pg_net again.
drop extension if exists pg_net;
