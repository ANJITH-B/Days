package store

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"backend/internal/models"
	"backend/internal/schedule"
)

// instanceColumns lists an instance's columns, qualified with table alias t if given.
func instanceColumns(t string) string {
	if t != "" {
		t += "."
	}
	return fmt.Sprintf(`%[1]sinstance_id, %[1]saction_id, %[1]sroutine_id, %[1]sscheduled_date,
		lower(%[1]sstatus), %[1]srescheduled_to, %[1]scompleted_at`, t)
}

func scanInstance(row pgx.Row) (models.DailyActionInstance, error) {
	var i models.DailyActionInstance
	var scheduled time.Time
	var rescheduledTo, completedAt *time.Time
	if err := row.Scan(&i.InstanceID, &i.ActionID, &i.RoutineID, &scheduled, &i.Status, &rescheduledTo, &completedAt); err != nil {
		return i, err
	}
	i.ScheduledDate = models.DateOf(scheduled)
	if rescheduledTo != nil {
		d := models.DateOf(*rescheduledTo)
		i.RescheduledTo = &d
	}
	if completedAt != nil {
		t := models.Timestamp(*completedAt)
		i.CompletedAt = &t
	}
	return i, nil
}

// InstancesForDate returns the checklist for date, first creating entries for
// any action due that day. Entries are kept, so check-offs stick. Days are
// counted in the user's timezone, loc.
func (s *Store) InstancesForDate(ctx context.Context, userID string, date models.Date, loc *time.Location) ([]models.DailyActionInstance, error) {
	rows, err := s.pool.Query(ctx, `
		select `+actionColumns("a")+`
		from actions a join routines r using (routine_id)
		where a.user_id = $1 and r.is_active
		order by a.created_at, a.action_id`, userID)
	if err != nil {
		return nil, err
	}
	candidates, err := collect(rows, scanAction)
	if err != nil {
		return nil, err
	}

	// The insert and the read go to the database as one batch (one round trip).
	batch := &pgx.Batch{}
	if due := schedule.DueActions(candidates, date, models.TodayIn(loc), loc); len(due) > 0 {
		actionIDs := make([]string, len(due))
		routineIDs := make([]string, len(due))
		for i, a := range due {
			actionIDs[i], routineIDs[i] = a.ActionID, a.RoutineID
		}
		batch.Queue(`
			insert into daily_action_instances (action_id, routine_id, user_id, scheduled_date)
			select t.action_id, t.routine_id, $3::uuid, $4::date
			from unnest($1::uuid[], $2::uuid[]) with ordinality as t(action_id, routine_id, n)
			order by t.n
			on conflict (action_id, scheduled_date) do nothing`,
			actionIDs, routineIDs, userID, date.Time())
	}

	// Hide paused routines entirely, and open items whose action was paused since.
	// Completed entries stay as history.
	var instances []models.DailyActionInstance
	batch.Queue(`
		select `+instanceColumns("i")+`
		from daily_action_instances i
		join routines r using (routine_id)
		join actions a using (action_id)
		where i.user_id = $1 and i.scheduled_date = $2 and r.is_active
		  and (i.status = 'COMPLETED' or a.status <> 'PAUSED')
		order by i.position`, userID, date.Time()).Query(func(rows pgx.Rows) (err error) {
		instances, err = collect(rows, scanInstance)
		return err
	})
	if err := s.pool.SendBatch(ctx, batch).Close(); err != nil {
		return nil, err
	}
	return instances, nil
}

// UpdateInstance sets a checklist entry's status. Rescheduling also adds a
// pending entry on the new day (rescheduledTo must be set then), and checking
// off a progressive step completes that step, unlocking the next one.
func (s *Store) UpdateInstance(ctx context.Context, userID, instanceID, status string, rescheduledTo *models.Date) (
	instance models.DailyActionInstance, moved *models.DailyActionInstance, err error,
) {
	dbStatus := strings.ToUpper(status)
	err = s.tx(ctx, func(tx pgx.Tx) error {
		current, err := scanInstance(tx.QueryRow(ctx, `
			select `+instanceColumns("")+` from daily_action_instances
			where instance_id = $1 and user_id = $2 for update`, instanceID, userID))
		if err != nil {
			return notFoundIfNoRows(err)
		}

		var to *time.Time
		if status == models.InstanceRescheduled {
			if rescheduledTo == nil || !rescheduledTo.After(current.ScheduledDate) {
				return &ValidationError{"rescheduled_to must be a YYYY-MM-DD date after scheduled_date"}
			}
			t := rescheduledTo.Time()
			to = &t
			m, err := scanInstance(tx.QueryRow(ctx, `
				with inserted as (
					insert into daily_action_instances (action_id, routine_id, user_id, scheduled_date)
					values ($1, $2, $3, $4)
					on conflict (action_id, scheduled_date) do nothing
					returning `+instanceColumns("")+`
				)
				select * from inserted
				union all
				select `+instanceColumns("")+` from daily_action_instances
				where action_id = $1 and scheduled_date = $4
				limit 1`, current.ActionID, current.RoutineID, userID, t))
			if err != nil {
				return err
			}
			moved = &m
		}

		instance, err = scanInstance(tx.QueryRow(ctx, `
			update daily_action_instances set
				status = $2::text,
				rescheduled_to = $3,
				completed_at = case when $2::text = 'COMPLETED' then now() end
			where instance_id = $1
			returning `+instanceColumns(""), instanceID, dbStatus, to))
		if err != nil {
			return err
		}

		_, err = tx.Exec(ctx, `
			update actions set status = case when $2::text = 'COMPLETED' then 'COMPLETED' else 'ACTIVE' end
			where action_id = $1 and mode = 'PROGRESSIVE'
			  and ($2::text = 'COMPLETED' or status = 'COMPLETED')`, current.ActionID, dbStatus)
		return err
	})
	return instance, moved, err
}
