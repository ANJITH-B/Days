package models

import (
	"encoding/json"
	"errors"
	"time"
)

const dateLayout = "2006-01-02"

// Date is a calendar day, serialized as "YYYY-MM-DD". Stored as midnight UTC so
// day arithmetic never crosses a DST change.
type Date struct{ t time.Time }

// DateOf returns the UTC calendar day containing t. Use it for Postgres date
// values, which arrive as midnight UTC.
func DateOf(t time.Time) Date { return DateIn(t, time.UTC) }

// DateIn returns the calendar day containing t in loc.
func DateIn(t time.Time, loc *time.Location) Date {
	y, m, d := t.In(loc).Date()
	return Date{time.Date(y, m, d, 0, 0, 0, 0, time.UTC)}
}

// TodayIn returns the current calendar day in loc.
func TodayIn(loc *time.Location) Date { return DateIn(time.Now(), loc) }

// ParseDate accepts only strict, real "YYYY-MM-DD" dates.
func ParseDate(s string) (Date, error) {
	t, err := time.Parse(dateLayout, s)
	if err != nil {
		return Date{}, errors.New("date must be formatted YYYY-MM-DD")
	}
	return Date{t}, nil
}

func (d Date) Time() time.Time              { return d.t }
func (d Date) String() string               { return d.t.Format(dateLayout) }
func (d Date) AddDays(n int) Date           { return Date{d.t.AddDate(0, 0, n)} }
func (d Date) Before(o Date) bool           { return d.t.Before(o.t) }
func (d Date) After(o Date) bool            { return d.t.After(o.t) }
func (d Date) Equal(o Date) bool            { return d.t.Equal(o.t) }
func (d Date) DaysUntil(to Date) int        { return int(to.t.Sub(d.t).Hours() / 24) }
func (d Date) MarshalJSON() ([]byte, error) { return json.Marshal(d.String()) }
