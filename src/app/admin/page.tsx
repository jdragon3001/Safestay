"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { countdown, KIND_LABEL, type BedKind } from "@/lib/safestay";
import { BrandMark } from "@/components/Onboarding";
import ShelterSetup from "@/components/ShelterSetup";

type StaffShelter = { id: string; name: string; approved: boolean; accepting: boolean };
type BedRow = { kind: BedKind; total: number; occupied: number };
type Res = {
  id: string;
  kind: BedKind;
  guest_name: string;
  expires_at: string;
  created_at: string;
};

const ORDER: BedKind[] = ["male", "female", "family"];

export default function Admin() {
  const router = useRouter();
  const [shelter, setShelter] = useState<StaffShelter | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Bumped once sign-up finishes, to load the shelter that now exists.
  const [reload, setReload] = useState(0);
  const [beds, setBeds] = useState<BedRow[]>([]);
  const [holds, setHolds] = useState<Res[]>([]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async (shelterId: string) => {
    const [{ data: b }, { data: r }] = await Promise.all([
      supabase.from("bed_types").select("kind,total,occupied").eq("shelter_id", shelterId),
      supabase
        .from("reservations")
        .select("id,kind,guest_name,expires_at,created_at")
        .eq("shelter_id", shelterId)
        .eq("status", "held")
        .gt("expires_at", new Date().toISOString())
        .order("expires_at"),
    ]);
    setBeds((b as BedRow[]) ?? []);
    setHolds((r as Res[]) ?? []);
  }, []);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    (async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return router.replace("/admin/login");

      const { data: link, error: linkError } = await supabase
        .from("shelter_admins")
        .select("shelter_id, shelters(id,name,approved,accepting)")
        .limit(1)
        .maybeSingle();
      const s = (link as { shelters: StaffShelter } | null)?.shelters;
      // A failed lookup is not "no shelter": showing sign-up to existing staff
      // would be worse than showing nothing.
      if (linkError) return setLoadError(linkError.message);
      if (!s) {
        // Signed in with no shelter: either the platform admin, or a new sign-up.
        const { data: isPlatform } = await supabase.rpc("is_platform_admin");
        if (isPlatform) return router.replace("/admin/platform");
        return setNeedsSetup(true);
      }
      setNeedsSetup(false);
      setShelter(s);
      load(s.id);

      if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission();
      }

      channel = supabase
        .channel("admin")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "reservations", filter: `shelter_id=eq.${s.id}` },
          (payload) => {
            const row = payload.new as Res & { status?: string };
            // A person is walking here right now — that deserves an interruption.
            // `typeof`, not `Notification?.` — on iPhone the name does not exist at
            // all, and the throw would skip the reload below.
            if (
              payload.eventType === "INSERT" &&
              typeof Notification !== "undefined" &&
              Notification.permission === "granted"
            ) {
              new Notification("Bed reserved", {
                body: `${row.guest_name} · ${KIND_LABEL[row.kind]} · arriving within 30 min`,
              });
            }
            load(s.id);
          },
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "bed_types", filter: `shelter_id=eq.${s.id}` },
          () => load(s.id),
        )
        .subscribe();
      // Safety net: right after a database restart Realtime drops the first event
      // to the first subscriber (reproduced locally), and a person walking here
      // must not be invisible until someone reloads.
      poll = setInterval(() => load(s.id), 30_000);
    })();
    return () => {
      if (channel) supabase.removeChannel(channel);
      if (poll) clearInterval(poll);
    };
  }, [router, load, reload]);

  const rows = useMemo(
    () =>
      // All three kinds, so a shelter can start offering one it skipped at sign-up.
      ORDER.map((k) => {
        const b = beds.find((x) => x.kind === k) ?? { kind: k, total: 0, occupied: 0 };
        const held = holds.filter((h) => h.kind === k).length;
        return { ...b, held, available: Math.max(0, b.total - b.occupied - held) };
      }),
    [beds, holds],
  );

  const live = holds.filter((h) => !countdown(h.expires_at).expired);

  async function adjust(kind: BedKind, field: "total" | "occupied", delta: number) {
    if (!shelter) return;
    const b = beds.find((x) => x.kind === kind) ?? { kind, total: 0, occupied: 0 };
    const next = { ...b, [field]: b[field] + delta };
    if (next.total < 0 || next.occupied < 0 || next.occupied > next.total) return;
    setBeds((prev) => [...prev.filter((x) => x.kind !== kind), next]); // optimistic
    // Upsert, because a kind skipped at sign-up has no row yet.
    await supabase.from("bed_types").upsert({ shelter_id: shelter.id, ...next });
  }

  async function setAccepting(accepting: boolean) {
    if (!shelter) return;
    setShelter({ ...shelter, accepting }); // optimistic
    const { error } = await supabase.from("shelters").update({ accepting }).eq("id", shelter.id);
    if (error) setShelter({ ...shelter, accepting: !accepting });
  }

  if (needsSetup) return <ShelterSetup onDone={() => setReload((n) => n + 1)} />;

  if (!shelter)
    return (
      <div className="min-h-dvh grid place-items-center px-6 text-center">
        {loadError ? (
          <p role="alert" className="text-full">
            Could not load your shelter: {loadError}. Reload to try again.
          </p>
        ) : (
          <BrandMark />
        )}
      </div>
    );

  return (
    <main className="min-h-dvh">
      <header className="bg-surface border-b border-line">
        <div className="max-w-4xl mx-auto flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark />
            <div className="min-w-0">
              <div className="font-display text-[15px] font-semibold leading-none truncate">
                {shelter.name}
              </div>
              <div className="text-[11.5px] text-ink-3 mt-1">Tonight&apos;s beds</div>
            </div>
          </div>
          <button
            className="text-[13px] text-ink-3 hover:text-ink px-2 py-1"
            onClick={async () => {
              await supabase.auth.signOut();
              router.replace("/admin/login");
            }}
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-5 py-7">
        {!shelter.approved && (
          <p className="mb-5 rounded-card bg-few-soft text-ink px-4 py-3.5 text-[14px] leading-relaxed">
            <strong>Waiting for approval.</strong> We check every new shelter before it appears on
            the map. You can set your bed counts now — they go live the moment you&apos;re approved.
          </p>
        )}

        {/* One switch for "we are shut", so nobody has to zero every count by hand. */}
        <section
          className={`mb-7 rounded-card border px-4 py-4 flex items-center justify-between gap-4 flex-wrap ${
            shelter.accepting ? "bg-surface border-line" : "bg-full-soft border-full/30"
          }`}
        >
          <div className="min-w-0 flex-1 basis-56">
            <div className="text-[17px] font-bold" data-testid="intake-status">
              {shelter.accepting ? "Open — taking people" : "Closed — not accepting people"}
            </div>
            <p className="text-[13.5px] text-ink-2 mt-0.5">
              {shelter.accepting
                ? "People can see your free beds and hold one."
                : "You show as closed and nobody new can hold a bed. People already on the way keep theirs."}
            </p>
          </div>
          <button
            onClick={() => setAccepting(!shelter.accepting)}
            className={shelter.accepting ? "btn-quiet" : "btn-primary"}
          >
            {shelter.accepting ? "Not accepting people" : "Start accepting people"}
          </button>
        </section>

        {/* Focal: what is free right now, and who is on the way. */}
        <section>
          <h2 className="text-[13px] font-medium text-ink-2 mb-3">Beds</h2>
          <div className="grid gap-3.5 sm:grid-cols-3">
            {rows.map((r) => (
              <div key={r.kind} className="bg-surface border border-line rounded-card p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-medium">{KIND_LABEL[r.kind]}</span>
                  <span className="text-[11.5px] text-ink-3 num">{r.total} total</span>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span
                    className={`font-display num text-[42px] leading-none font-semibold ${
                      r.available === 0 ? "text-ink-3" : r.available <= 2 ? "text-few" : "text-open"
                    }`}
                  >
                    {r.available}
                  </span>
                  <span className="text-[12.5px] text-ink-2">free now</span>
                </div>
                <p className="text-[12px] text-ink-3 mt-1.5 num">
                  {r.occupied} filled{r.held > 0 ? ` · ${r.held} held` : ""}
                </p>

                <div className="mt-4 flex flex-col gap-2">
                  <Stepper
                    label="Filled"
                    value={r.occupied}
                    onDec={() => adjust(r.kind, "occupied", -1)}
                    onInc={() => adjust(r.kind, "occupied", 1)}
                    canDec={r.occupied > 0}
                    canInc={r.occupied < r.total}
                  />
                  <Stepper
                    label="Capacity"
                    value={r.total}
                    onDec={() => adjust(r.kind, "total", -1)}
                    onInc={() => adjust(r.kind, "total", 1)}
                    canDec={r.total > r.occupied}
                    canInc
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-8" data-testid="arrivals">
          <h2 className="text-[13px] font-medium text-ink-2 mb-3">
            On the way{live.length > 0 && <span className="text-ink-3"> · {live.length}</span>}
          </h2>

          {live.length === 0 ? (
            <p data-testid="no-arrivals" className="bg-surface border border-line rounded-card px-5 py-8 text-center text-[13.5px] text-ink-3">
              Nobody is holding a bed right now.
              <br />
              Reservations appear here the moment they&apos;re made.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {live.map((h) => (
                <Arrival key={h.id} res={h} tick={tick} />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Stepper({
  label,
  value,
  onDec,
  onInc,
  canDec,
  canInc,
}: {
  label: string;
  value: number;
  onDec: () => void;
  onInc: () => void;
  canDec: boolean;
  canInc: boolean;
}) {
  const btn =
    "w-11 h-11 rounded-[11px] border border-line bg-surface text-[19px] leading-none text-ink " +
    "disabled:opacity-30 disabled:cursor-not-allowed hover:border-line-2";
  return (
    <div className="flex items-center justify-between gap-2 bg-canvas rounded-xl p-1.5 pl-3">
      <span className="text-[12.5px] text-ink-2">{label}</span>
      <div className="flex items-center gap-1.5">
        <button className={btn} onClick={onDec} disabled={!canDec} aria-label={`One fewer ${label}`}>
          −
        </button>
        <span className="num w-7 text-center text-[15px] font-medium">{value}</span>
        <button className={btn} onClick={onInc} disabled={!canInc} aria-label={`One more ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}

/** Mirrors the seeker's paper stub: the name they give at the door is the name here. */
function Arrival({ res, tick }: { res: Res; tick: number }) {
  const [busy, setBusy] = useState(false);
  void tick; // re-render each second for the countdown
  const { label, secs } = countdown(res.expires_at);
  const tight = secs < 5 * 60;

  async function act(fn: "mark_arrived" | "mark_no_show") {
    setBusy(true);
    await supabase.rpc(fn, { p_id: res.id });
    setBusy(false);
  }

  return (
    <div className="bg-surface border border-line rounded-card px-4 py-3.5 flex items-center gap-4 flex-wrap">
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[19px] font-semibold text-brand leading-tight truncate">
          {res.guest_name}
        </span>
        <span className="block text-[13px] mt-0.5">{KIND_LABEL[res.kind]}</span>
        <span className={`block text-[12.5px] num mt-0.5 ${tight ? "text-few" : "text-ink-3"}`}>
          {label} left to arrive
        </span>
      </span>
      <span className="flex gap-2">
        <button
          disabled={busy}
          onClick={() => act("mark_arrived")}
          className="h-11 px-4 rounded-xl bg-open text-surface text-[13.5px] font-medium disabled:opacity-50"
        >
          Arrived
        </button>
        <button
          disabled={busy}
          onClick={() => act("mark_no_show")}
          className="h-11 px-4 rounded-xl bg-surface border border-line text-[13.5px] text-ink-2 disabled:opacity-50 hover:border-line-2"
        >
          No-show
        </button>
      </span>
    </div>
  );
}
