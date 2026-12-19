import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router";

import { ButtonLink } from "~/components/ui/button";
import { Heading, Text } from "~/components/ui/typography";
import {
  addDays,
  formatDayOfMonth,
  formatLongDate,
  formatWeekday,
  relativeDayName,
  weekOf,
} from "~/lib/dates";
import type { DateKey } from "~/lib/models";
import { focusRing, tv } from "~/lib/tv";
import { prefetchHandlers } from "~/lib/queries";

const dayHref = (date: DateKey) => `/today?date=${date}`;

export const weekStrip = tv({
  slots: {
    root: "grid grid-cols-7 gap-1",
    day: [
      "flex flex-col items-center gap-1 rounded-md py-2 transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none",
      focusRing,
    ],
    weekday: "text-xs font-medium text-text-muted",
    number: "grid size-8 place-items-center rounded-full text-sm font-medium text-text-primary tabular-nums",
    marker: "size-1 rounded-full",
  },
  variants: {
    selected: {
      true: { number: "bg-primary text-primary-foreground", weekday: "text-text-primary" },
    },
    isToday: {
      true: { marker: "bg-accent" },
      false: { marker: "bg-transparent" },
    },
  },
});

export function DayHeader({ date, today }: { date: DateKey; today: DateKey }) {
  return (
    <header className="mb-6 space-y-4 md:mb-8">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <Heading size="page">{relativeDayName(date, today)}</Heading>
          <Text>{formatLongDate(date)}</Text>
        </div>
        <div className="flex items-center gap-1">
          {date !== today && (
            <ButtonLink to={dayHref(today)} intent="secondary" size="sm" className="mr-1">
              Today
            </ButtonLink>
          )}
          <ButtonLink to={dayHref(addDays(date, -1))} intent="ghost" size="icon" aria-label="Previous day">
            <ChevronLeft />
          </ButtonLink>
          <ButtonLink to={dayHref(addDays(date, 1))} intent="ghost" size="icon" aria-label="Next day">
            <ChevronRight />
          </ButtonLink>
        </div>
      </div>
      <WeekStrip date={date} today={today} />
    </header>
  );
}

function WeekStrip({ date, today }: { date: DateKey; today: DateKey }) {
  return (
    <nav aria-label="Week" className={weekStrip().root()}>
      {weekOf(date).map((day) => {
        const styles = weekStrip({ selected: day === date, isToday: day === today });
        return (
          <Link
            key={day}
            to={dayHref(day)}
            prefetch="intent"
            {...prefetchHandlers(dayHref(day))}
            aria-current={day === date ? "date" : undefined}
            aria-label={`${relativeDayName(day, today)}, ${formatLongDate(day)}`}
            className={styles.day()}
          >
            <span className={styles.weekday()}>{formatWeekday(day).charAt(0)}</span>
            <span className={styles.number()}>{formatDayOfMonth(day)}</span>
            <span aria-hidden className={styles.marker()} />
          </Link>
        );
      })}
    </nav>
  );
}
