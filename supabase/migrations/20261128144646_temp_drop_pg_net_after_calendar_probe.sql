-- Probe done: the feed returns 200 text/calendar with every event. Remove pg_net again.
drop extension if exists pg_net;
