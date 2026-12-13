"use client";

import { useId, useState } from "react";
import { Icon } from "./icon";

export interface DayLogItem {
  /** Stable key, for example the matter or task ID. */
  readonly id: string;
  /** Says what to do: "Harborview supply agreement: redlines". */
  readonly title: string;
  /** "Matter", "Contract", "Deadline". */
  readonly kind?: string;
  /** Scheduled items: the calendar time, "09:00". */
  readonly time?: string;
  /** Items with no set time: "Today", "By Fri". */
  readonly due?: string;
  /** New items: when it arrived, "10:42". Shown after the title, never in
   * the when-column. */
  readonly arrived?: string;
  /** Just finished: shows Done with Undo until the consumer removes it. */
  readonly done?: boolean;
}

export interface DayLogDoneItem {
  readonly id: string;
  readonly title: string;
  readonly kind?: string;
  readonly doneAt?: string;
  /** "You", "Paralegal", a person's name. */
  readonly doneBy?: string;
}

export interface DayLogProps {
  /** "Thursday, 13 December". */
  readonly date: string;
  /** Scheduled work, in time order. */
  readonly items?: readonly DayLogItem[];
  /** Work with no set time. */
  readonly untimed?: readonly DayLogItem[];
  /** Arrived since the person signed in, newest last. */
  readonly newItems?: readonly DayLogItem[];
  /** Adds a round check button to each open row. */
  readonly onDone?: (item: DayLogItem) => void;
  readonly onUndo?: (item: DayLogItem) => void;
  readonly doneItems?: readonly DayLogDoneItem[];
  /** Defaults to doneItems.length. */
  readonly doneCount?: number;
}

const ROW =
  "grid min-h-6 grid-cols-[64px_1fr_auto] items-center gap-3 border-t border-line py-2.5 text-sm first:border-t-0";
const MUTED = "text-[13px] text-ink-muted";

function GroupLabel({ children }: { readonly children: string }) {
  return (
    <p className="mt-4 flex items-center gap-3 text-[13px] leading-[18px] font-semibold text-ink-muted after:flex-1 after:border-t after:border-line after:content-['']">
      {children}
    </p>
  );
}

/**
 * What's still open today, as a ledger: scheduled work by time, then work
 * with no set time, then new work logged below as it arrives (never inserted
 * above what the person has read). Finished work shows Done with Undo; the
 * consumer then moves it to the Done today record. The when-column only ever
 * means when something is due.
 */
export function DayLog({
  date,
  items = [],
  untimed = [],
  newItems = [],
  onDone,
  onUndo,
  doneItems = [],
  doneCount = doneItems.length,
}: DayLogProps) {
  const headingId = useId();
  const [recordOpen, setRecordOpen] = useState(false);

  function row(item: DayLogItem, when: string | undefined, live: boolean) {
    if (item.done) {
      return (
        <li key={item.id} className={`${ROW} text-ink-muted`}>
          <span className="flex">
            <Icon name="check" size={16} />
          </span>
          <span className="min-w-0">
            <s className="decoration-line-strong">{item.title}</s>
            <span className={MUTED}> · Done</span>
          </span>
          <button
            type="button"
            onClick={() => onUndo?.(item)}
            className="cursor-pointer text-[13px] font-semibold text-accent underline underline-offset-3"
          >
            Undo<span className="sr-only">: {item.title}</span>
          </button>
        </li>
      );
    }
    return (
      <li key={item.id} className={ROW}>
        <span className={`${MUTED} tabular-nums`}>{when ?? ""}</span>
        <span className="flex min-w-0 items-center gap-2">
          {onDone ? (
            <button
              type="button"
              aria-label={`Mark done: ${item.title}`}
              onClick={() => onDone(item)}
              className="size-6 shrink-0 cursor-pointer rounded-full border-[1.5px] border-line-strong hover:border-accent hover:bg-accent-soft"
            />
          ) : null}
          {live ? (
            <>
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-brand-orange"
              />
              <span className="sr-only">New: </span>
            </>
          ) : null}
          <span>
            {item.title}
            {live && item.arrived ? (
              <span className={MUTED}> · arrived {item.arrived}</span>
            ) : null}
          </span>
        </span>
        {item.kind ? <span className={MUTED}>{item.kind}</span> : <span />}
      </li>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-line bg-surface px-6 py-5 text-ink"
    >
      <h2
        id={headingId}
        className="mb-1.5 text-[22px] leading-[30px] font-medium"
      >
        {date}
      </h2>
      {items.length > 0 ? (
        <ol>{items.map((item) => row(item, item.time, false))}</ol>
      ) : null}
      {untimed.length > 0 ? (
        <>
          <GroupLabel>No set time</GroupLabel>
          <ol>{untimed.map((item) => row(item, item.due, false))}</ol>
        </>
      ) : null}
      {newItems.length > 0 ? (
        <GroupLabel>New since you signed in</GroupLabel>
      ) : null}
      {/* Always rendered, so screen readers announce arrivals without the
          person losing their place. */}
      <ol aria-live="polite">
        {newItems.map((item) => row(item, item.time ?? item.due, true))}
      </ol>
      {doneCount > 0 ? (
        <div
          className={`mt-4 flex items-center justify-between border-t border-line pt-3 ${MUTED}`}
        >
          <span>Done today ({doneCount})</span>
          {doneItems.length > 0 ? (
            <button
              type="button"
              aria-expanded={recordOpen}
              onClick={() => setRecordOpen(!recordOpen)}
              className="cursor-pointer font-semibold text-accent underline underline-offset-3"
            >
              {recordOpen ? "Hide" : "Show"}
            </button>
          ) : null}
        </div>
      ) : null}
      {recordOpen && doneItems.length > 0 ? (
        <ol className="text-ink-muted">
          {doneItems.map((item) => (
            <li key={item.id} className={ROW}>
              <span className="tabular-nums">{item.doneAt ?? ""}</span>
              <span>
                {item.title}
                {item.doneBy ? (
                  <span className={MUTED}> · {item.doneBy}</span>
                ) : null}
              </span>
              {item.kind ? (
                <span className={MUTED}>{item.kind}</span>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
