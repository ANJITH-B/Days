-- The day an action's schedule counts from. Users pick it in the editor's
-- calendar ("first/next on …"); until now it was always the day it was created.
alter table actions add column if not exists start_date date;

-- Existing actions keep their schedule: the creation day in the owner's timezone.
update actions a
set start_date = (a.created_at at time zone coalesce(p.timezone, 'UTC'))::date
from profiles p
where p.user_id = a.user_id and a.start_date is null;
