"use client";

import { useState } from "react";
import Link from "next/link";
import { setWantsLocation, type BedKind } from "@/lib/safestay";

// The number people can text instead; unset until an SMS line is connected.
const SMS_NUMBER = process.env.NEXT_PUBLIC_SMS_NUMBER;

const CHOICES: { kind: BedKind; label: string; sub: string }[] = [
  { kind: "male", label: "A man", sub: "Men's beds" },
  { kind: "female", label: "A woman", sub: "Women's beds" },
  { kind: "family", label: "A family", sub: "Room for a household with children" },
];

/**
 * The only thing SafeStay ever asks. No name, no account, no phone number —
 * one question, because shelters allocate beds by household type and nothing
 * else here needs to know who you are.
 */
export default function Onboarding({ onDone }: { onDone: (kind: BedKind) => void }) {
  const [kind, setKind] = useState<BedKind | null>(null);

  // Only records the preference — the map screen does the actual locating, so
  // it also happens on every later visit when onboarding no longer runs.
  function finish(withLocation: boolean) {
    if (!kind) return;
    setWantsLocation(withLocation);
    onDone(kind);
  }

  return (
    <main className="min-h-dvh flex flex-col px-6 py-10 max-w-md mx-auto">
      <div className="flex-1 flex flex-col justify-center">
        <div className="mb-9">
          <div className="flex items-center gap-2.5 mb-7">
            <LampMark />
            <span className="font-display text-[17px] font-semibold tracking-tight">SafeStay</span>
          </div>
          <h1 className="font-display text-[34px] leading-[1.1] font-semibold">
            Let&apos;s find you a bed tonight.
          </h1>
          <p className="text-ink-2 mt-3 text-[15px] leading-relaxed">
            One question, then a map. We never ask your name and you don&apos;t make an account.
          </p>
        </div>

        <fieldset>
          <legend className="text-[13px] font-medium text-ink-2 mb-3">Who is staying?</legend>
          <div className="flex flex-col gap-2.5">
            {CHOICES.map((c) => {
              const on = kind === c.kind;
              return (
                <button
                  key={c.kind}
                  onClick={() => setKind(c.kind)}
                  aria-pressed={on}
                  className={`text-left rounded-card border px-5 py-4 bg-surface ${
                    on ? "border-ink ring-1 ring-ink" : "border-line hover:border-line-2"
                  }`}
                >
                  <div className="font-display text-[19px] font-semibold">{c.label}</div>
                  <div className="text-[13px] text-ink-3 mt-0.5">{c.sub}</div>
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className="pt-8">
        <button className="btn-primary w-full" disabled={!kind} onClick={() => finish(true)}>
          Show shelters near me
        </button>
        <button
          className="w-full text-[13.5px] text-ink-3 mt-4 py-2 hover:text-ink-2"
          disabled={!kind}
          onClick={() => finish(false)}
        >
          Skip location — show all shelters
        </button>
        <p className="text-center mt-7 pt-5 border-t border-line text-[12.5px] text-ink-3">
          {SMS_NUMBER && (
            <span className="block mb-2.5">
              No data? Text <b className="font-semibold text-ink-2">BEDS</b> to{" "}
              <a href={`sms:${SMS_NUMBER.replace(/[^\d+]/g, "")}`} className="underline text-ink-2">
                {SMS_NUMBER}
              </a>
            </span>
          )}
          <a href="/lite" className="hover:text-ink-2">
            Simple version
          </a>
          <span aria-hidden> · </span>
          <Link href="/admin/login" className="hover:text-ink-2">
            Shelter staff sign in
          </Link>
        </p>
      </div>
    </main>
  );
}

export function LampMark() {
  return (
    <span
      aria-hidden
      className="grid place-items-center w-8 h-8 rounded-[10px] bg-lamp-soft border border-lamp/20"
    >
      <span className="w-3 h-3 rounded-[3px] bg-lamp shadow-[0_0_10px_2px_rgba(180,84,26,.45)]" />
    </span>
  );
}
