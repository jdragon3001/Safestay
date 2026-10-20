"use client";

import { useEffect, useState } from "react";
import {
  countdown,
  directionsHref,
  KIND_LABEL,
  telHref,
  type Hold,
} from "@/lib/safestay";
import { BrandMark } from "./Onboarding";

/**
 * The signature object: a paper ticket stub. A held bed should feel like
 * something you are carrying, not a row in a database — the code is huge
 * because someone will read it aloud at a desk, and the clock is a warm bar
 * that drains rather than a red timer that panics.
 */
export default function HoldTicket({
  hold,
  walkMins,
  onCancel,
  onOutcome,
  onDismiss,
}: {
  hold: Hold;
  walkMins: number | null;
  onCancel: () => void;
  /** The person's own word on whether the bed was really there. */
  onOutcome: (gotBed: boolean) => void;
  onDismiss: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const { expired: timeUp, secs, label } = countdown(hold.expires_at, now);
  // Checked in or marked a no-show by staff: the clock no longer means anything.
  const expired = timeUp || hold.status !== "held";

  const pct = Math.max(0, Math.min(100, (secs / (30 * 60)) * 100));
  const tight = secs < 5 * 60;
  const enoughTime = walkMins != null && secs > walkMins * 60;

  // The hold used to vanish here. Now it asks, because this is the one moment
  // everyone who held a bed can tell us whether the shelter kept its word.
  if (expired)
    return (
      <main className="min-h-dvh flex flex-col justify-center px-5 py-6 max-w-md mx-auto">
        <p className="text-[13px] font-bold uppercase tracking-wide text-ink-2">Your hold has ended</p>
        <h1 className="text-[28px] font-extrabold leading-tight mt-2">
          Did you get your bed at {hold.shelter_name}?
        </h1>
        <p className="text-[15px] text-ink-2 mt-3 leading-relaxed">
          Your answer helps us keep shelters honest about their beds.
        </p>
        <div className="mt-7">
          <Outcome onOutcome={onOutcome} />
        </div>
        <button className="w-full text-[14px] text-ink-2 py-4 mt-2" onClick={onDismiss}>
          I didn&apos;t go
        </button>
      </main>
    );

  return (
    <main className="min-h-dvh flex flex-col px-5 py-6 max-w-md mx-auto">
      <div className="flex items-center gap-2.5 mb-6">
        <BrandMark />
        <span className="font-display text-[17px] font-semibold tracking-tight">SafeStay</span>
      </div>

      <div className="flex-1 flex flex-col justify-center">
        <div className="bg-surface rounded-sheet lift overflow-hidden">
          <div className="px-6 pt-7 pb-6 text-center">
            <p className="text-[13px] font-medium text-ink-2 tracking-wide uppercase">
              Bed held for you
            </p>
            <p className="font-display text-[22px] font-semibold mt-3 leading-tight">
              {hold.shelter_name}
            </p>
            <p className="text-[14px] text-ink-2 mt-1">{hold.shelter_address}</p>
            <p className="text-[13px] text-ink-3 mt-2">{KIND_LABEL[hold.kind]}</p>
          </div>

          {/* The tear line. */}
          <div className="relative h-6">
            <span className="absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-canvas" />
            <span className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-canvas" />
            <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-line-2" />
          </div>

          <div className="px-6 pb-7 text-center">
            <p className="text-[13px] text-ink-2">Give your name at the door</p>
            <p className="font-display text-[46px] leading-tight font-semibold mt-2 text-brand break-words">
              {hold.guest_name}
            </p>
            <p className="text-[12.5px] text-ink-3 mt-1.5">
              They have your bed under this name — you don&apos;t need your phone.
            </p>

            <div className="mt-7">
              <div className="h-2 rounded-full bg-sunk overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-1000 ease-linear"
                  style={{ width: `${pct}%`, background: tight ? "var(--color-few)" : "var(--color-open)" }}
                />
              </div>
              <p className="num font-display text-[30px] font-semibold mt-3 leading-none">{label}</p>
              <p className="text-[12.5px] text-ink-3 mt-1.5">left to get there and check in</p>
              <p className="text-[13.5px] text-ink-2 mt-3 px-2 leading-relaxed">
                {walkMins == null
                  ? "Head over when you can — the bed is yours until the clock runs out."
                  : enoughTime
                    ? `It's about a ${walkMins} minute walk. You have time.`
                    : `It's about a ${walkMins} minute walk — call them if you can't make it.`}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 mt-5">
          <a className="btn-primary w-full" href={directionsHref(hold.lat, hold.lng)} target="_blank" rel="noopener">
            Walking directions
          </a>
          {hold.shelter_phone && (
            <a className="btn-quiet w-full" href={telHref(hold.shelter_phone)}>
              Call {hold.shelter_phone}
            </a>
          )}
          <div className="mt-4 pt-5 border-t border-line">
            <p className="text-[14px] font-semibold mb-2.5">When you get there</p>
            <Outcome onOutcome={onOutcome} />
          </div>
          <button
            className="w-full text-[13.5px] text-ink-3 py-3 hover:text-full"
            onClick={() => {
              if (confirm("Give up this bed? Someone else may take it.")) onCancel();
            }}
          >
            I&apos;m not going — release this bed
          </button>
        </div>
      </div>
    </main>
  );
}

function Outcome({ onOutcome }: { onOutcome: (gotBed: boolean) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button className="btn-primary" onClick={() => onOutcome(true)}>
        I got my bed
      </button>
      <button
        className="btn-quiet border-full/40 text-full"
        onClick={() => {
          if (confirm("Tell SafeStay this shelter had no bed for you?")) onOutcome(false);
        }}
      >
        No bed for me
      </button>
    </div>
  );
}
