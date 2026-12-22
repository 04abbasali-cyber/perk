"use client";

import { useState } from "react";
import { Select } from "@/components/ui/input";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Optional birthday, behind one tap so the form it sits in stays short. */
export function BirthdayFields({ month = "", day = "", error }: { month?: string; day?: string; error?: string }) {
  const [asked, setAsked] = useState(false);
  if (!asked && !error && !month && !day) {
    return <button type="button" onClick={() => setAsked(true)} className="w-fit py-1.5 text-[15px] text-ink underline underline-offset-4">Add my birthday for a treat</button>;
  }
  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-medium text-ink-soft">Birthday <span className="font-normal text-ink-muted">(optional)</span></legend>
      <div className="grid grid-cols-[1fr_6.5rem] gap-2.5">
        <Select className="h-12" name="birthMonth" aria-label="Birthday month" defaultValue={month} autoFocus={asked}>
          <option value="">Month</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </Select>
        <Select className="h-12" name="birthDay" aria-label="Birthday day" defaultValue={day}>
          <option value="">Day</option>
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </Select>
      </div>
      {error && <p className="mt-1.5 text-sm text-danger">{error}</p>}
    </fieldset>
  );
}
