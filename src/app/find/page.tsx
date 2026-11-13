// f01-uiux · structure: map over a two-part list (has room / full) · differs from last on: structure
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";
import {
  clearHoldId,
  clearKind,
  deviceId,
  directionsHref,
  formatMiles,
  KIND_LABEL,
  LEVEL_TEXT,
  levelOf,
  locate,
  milesBetween,
  readHoldId,
  readKind,
  readName,
  saveHoldId,
  saveKind,
  saveName,
  isTestMode,
  setTestMode,
  telHref,
  helpLine,
  walkMinutes,
  type BedKind,
  type Coords,
  type Hold,
  type Shelter,
} from "@/lib/safestay";
import Link from "next/link";
import Onboarding, { BrandMark, StaffFooter } from "@/components/Onboarding";
import HoldTicket from "@/components/HoldTicket";

const ShelterMap = dynamic(() => import("@/components/ShelterMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-sunk" />,
});

export default function Seeker() {
  const [ready, setReady] = useState(false);
  const [kind, setKind] = useState<BedKind | null>(null);
  const [me, setMe] = useState<Coords | null>(null);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [hold, setHold] = useState<Hold | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [test, setTest] = useState(false);
  const device = useRef<string>("");

  // ---- boot: everything the seeker "is" lives in their own browser ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      device.current = deviceId();
      const savedKind = readKind();
      const id = readHoldId();
      const { data } = await (id
        ? supabase.rpc("get_reservation", { p_id: id, p_device: device.current })
        : Promise.resolve({ data: null }));
      const r = (data as Hold[] | null)?.[0];
      // Keep the hold after its 30 minutes are up, so the ticket can ask whether
      // the bed was really there. Released by the person, or a day old: drop it.
      const recent =
        r && r.status !== "cancelled" && Date.now() - new Date(r.expires_at).getTime() < 12 * 3600e3;
      if (id && !recent) clearHoldId();
      if (cancelled) return;
      setKind(savedKind);
      // Re-sets the cookie /lite reads, for test mode switched on before it existed.
      if (isTestMode()) setTestMode(true);
      setTest(isTestMode());
      if (recent) setHold(r);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Shelters only show within 10 miles, so every visit asks where they are.
  useEffect(() => {
    if (!ready || !kind || me) return;
    let cancelled = false;
    (async () => {
      const coords = await locate();
      if (!cancelled && coords) setMe(coords);
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, kind, me]);

  const loadShelters = useCallback(async (k: BedKind) => {
    if (!me && !test) return setShelters([]);
    const { data } = await supabase.rpc("nearby_shelters", {
      p_kind: k,
      p_lat: me?.lat ?? null,
      p_lng: me?.lng ?? null,
      p_test: test,
    });
    // Until the database has the "accepting" column, a shelter with no answer is
    // open, not closed. Without this every shelter read as "not taking people".
    setShelters(((data as Shelter[]) ?? []).map((row) => ({ ...row, accepting: row.accepting ?? true })));
  }, [me, test]);

  // ---- fresh counts: someone else taking the last bed must show up here ----
  // Not Realtime: RLS gives anon no SELECT on reservations or bed_types, so
  // postgres_changes never delivers a single event to a seeker. Refetch on a
  // timer and whenever the tab comes back; reserve_bed refuses a stale hold anyway.
  useEffect(() => {
    if (!kind) return;
    const refresh = () => loadShelters(kind);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    const t = setInterval(refresh, 30_000);
    void refresh();
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(t);
    };
  }, [kind, loadShelters]);

  const sorted = useMemo(() => {
    const withDist = shelters.map((s) => ({
      s,
      mi: me ? milesBetween(me, s) : null,
    }));
    // Somewhere you can actually sleep outranks somewhere merely close.
    withDist.sort((a, b) => {
      const av = (x: typeof a) => (x.s.available > 0 ? 0 : 1);
      if (av(a) !== av(b)) return av(a) - av(b);
      if (a.mi != null && b.mi != null) return a.mi - b.mi;
      return b.s.available - a.s.available;
    });
    return withDist;
  }, [shelters, me]);

  async function reserve(s: Shelter, name: string) {
    setBusy(true);
    setError(null);
    saveName(name);
    const { data, error: err } = await supabase.rpc("reserve_bed", {
      p_shelter: s.id,
      p_kind: s.kind,
      p_device: device.current,
      p_name: name.trim(),
      p_lat: me?.lat ?? null,
      p_lng: me?.lng ?? null,
    });
    setBusy(false);
    if (err) {
      setError(err.message.replace(/^.*?:\s*/, ""));
      if (kind) loadShelters(kind);
      return;
    }
    const row = (data as { id: string }[])[0];
    saveHoldId(row.id);
    const { data: full } = await supabase.rpc("get_reservation", {
      p_id: row.id,
      p_device: device.current,
    });
    setHold((full as Hold[])[0]);
    setSelectedId(null);
  }

  async function release() {
    if (!hold) return;
    await supabase.rpc("cancel_reservation", { p_id: hold.id, p_device: device.current });
    clearHoldId();
    setHold(null);
  }

  function dropHold() {
    clearHoldId();
    setHold(null);
  }

  async function reportOutcome(gotBed: boolean) {
    if (!hold) return;
    await supabase.rpc("report_outcome", {
      p_id: hold.id,
      p_device: device.current,
      p_got_bed: gotBed,
    });
    dropHold();
    setNotice(
      gotBed
        ? "Glad you made it. Thank you for telling us."
        : "We’re sorry. We’ve reported that shelter. Here are other places with room.",
    );
  }

  if (!ready) return <Splash />;

  if (hold)
    return (
      <HoldTicket
        hold={hold}
        walkMins={me ? walkMinutes(milesBetween(me, hold)) : null}
        onCancel={release}
        onOutcome={reportOutcome}
        onDismiss={dropHold}
      />
    );

  if (!kind)
    return (
      <Onboarding
        onDone={(k) => {
          saveKind(k);
          setKind(k);
          setTest(isTestMode());
        }}
      />
    );

  const selected = shelters.find((s) => s.id === selectedId) ?? null;

  return (
    <main className="h-dvh flex flex-col overflow-hidden">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3.5 py-2.5 bg-surface border-b border-line z-10">
        <Link href="/?home" className="flex items-center gap-1.5 justify-self-start">
          <BrandMark />
          <span className="text-[15px] font-extrabold tracking-tight">SafeStay</span>
        </Link>
        <button
          onClick={() => {
            clearKind();
            setKind(null);
            setSelectedId(null);
            setShelters([]);
          }}
          className="h-10 px-3 rounded-full border border-line-2 text-[13px] font-semibold whitespace-nowrap"
        >
          {KIND_LABEL[kind]}
          <span className="ml-1.5 font-medium text-brand underline underline-offset-2">Change</span>
        </button>
        <span />
      </header>

      {test && (
        <button
          onClick={() => {
            setTestMode(false);
            setTest(false);
          }}
          className="w-full text-left bg-few-soft px-4 py-3 text-[14.5px] font-medium z-10"
        >
          Test mode: demo shelters only. <span className="underline text-ink-2">Turn off</span>
        </button>
      )}
      {notice && (
        <button
          onClick={() => setNotice(null)}
          className="w-full text-left bg-brand-soft px-4 py-3 text-[14.5px] font-medium z-10"
        >
          {notice} <span className="underline text-ink-2">Close</span>
        </button>
      )}

      <div className="relative flex-1 min-h-0">
        <div className="absolute inset-0 z-0">
          <ShelterMap
            shelters={shelters}
            me={me}
            selectedId={selectedId}
            onSelect={setSelectedId}
            recenter={recenter}
          />
        </div>

        {selected ? (
          <ShelterSheet
            shelter={selected}
            miles={me ? milesBetween(me, selected) : null}
            busy={busy}
            error={error}
            onClose={() => {
              setSelectedId(null);
              setError(null);
            }}
            onReserve={(name) => reserve(selected, name)}
          />
        ) : (
          <ListSheet
            rows={sorted}
            located={me != null}
            help={helpLine(me)}
            test={test}
            onTestOn={() => setTest(true)}
            locating={locating}
            onPick={(id) => setSelectedId(id)}
            onRecenter={() => setRecenter((n) => n + 1)}
            onLocate={async () => {
              setLocating(true);
              const coords = await locate();
              setLocating(false);
              if (coords) setMe(coords);
              else setNotice("Couldn’t get your location. Allow location for this site in your browser settings, then try again.");
            }}
          />
        )}
      </div>
    </main>
  );
}

function Splash() {
  return (
    <div className="min-h-dvh grid place-items-center">
      <div className="text-center">
        <div className="flex items-center justify-center gap-2.5 opacity-60">
          <BrandMark />
          <span className="font-display text-[17px] font-semibold">SafeStay</span>
        </div>
        {/* In the server HTML, so a browser too old to run this page still gets
            a way out. A plain <a>: /lite is raw HTML, not a page the router loads. */}
        <p className="appear-late mt-6 text-[14px]">
          <a href="/lite" className="underline text-ink-2">
            Not loading? Use the simple version
          </a>
        </p>
      </div>
    </div>
  );
}

type Row = { s: Shelter; mi: number | null };

/** The resting state: the map above, a searchable list of places below. */
function ListSheet({
  rows,
  located,
  help,
  test,
  onTestOn,
  locating,
  onPick,
  onLocate,
  onRecenter,
}: {
  rows: Row[];
  located: boolean;
  help: string;
  test: boolean;
  onTestOn: () => void;
  locating: boolean;
  onPick: (id: string) => void;
  onLocate: () => void;
  onRecenter: () => void;
}) {
  const [q, setQ] = useState("");
  const [tall, setTall] = useState(false);
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter(({ s }) => `${s.name} ${s.address}`.toLowerCase().includes(needle))
    : rows;
  // `rows` arrives sorted, so each half keeps its closest-first order.
  const open = shown.filter((r) => r.s.available > 0);
  const closed = shown.filter((r) => r.s.available <= 0);

  return (
    <div
      className={`absolute inset-x-0 bottom-0 z-10 bg-surface lift flex flex-col ${
        tall ? "top-0" : "max-h-[56%] rounded-t-sheet"
      }`}
    >
      <div className="px-4 pt-4 pb-1 shrink-0">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          // The keyboard covers the bottom half, so searching takes the whole screen.
          onFocus={() => setTall(true)}
          placeholder="Search by shelter name or street"
          aria-label="Search shelters"
          enterKeyHint="search"
          className="w-full h-12 px-4 rounded-xl bg-sunk border border-line text-[16px]
                     placeholder:text-ink-3 focus:border-line-2 focus:bg-surface outline-none"
        />
        <div className="flex items-center justify-between">
          <button
            onClick={located ? onRecenter : onLocate}
            disabled={locating}
            className="h-11 text-[14px] font-semibold text-brand disabled:text-ink-3"
          >
            {locating ? "Finding you…" : located ? "Show where I am" : "Use my location"}
          </button>
          <button
            onClick={() => setTall((t) => !t)}
            className="h-11 text-[14px] font-semibold text-brand"
          >
            {tall ? "Show the map" : "See the full list"}
          </button>
        </div>
      </div>

      <div className="overflow-y-auto px-3 pb-5">
        {rows.length === 0 ? (
          <p className="text-center text-[15px] text-ink-2 py-10 px-6">
            {!located && !test
              ? "Share your location to see shelters within 10 miles of you."
              : `No shelters within 10 miles for this bed type. ${help}`}
          </p>
        ) : shown.length === 0 ? (
          <p className="text-center text-[15px] text-ink-2 py-10 px-6">
            No shelter matches “{q.trim()}”.
          </p>
        ) : (
          <>
            <ListHeading>
              Has room tonight{located && open.length > 1 ? " — closest first" : ""}
            </ListHeading>
            {open.length === 0 && (
              <p className="text-[14px] text-ink-2 px-2.5 py-3">
                Nowhere has room right now. Call a shelter — beds sometimes free up.
              </p>
            )}
            {open.map((r) => (
              <ShelterRow key={r.s.id} row={r} onPick={onPick} />
            ))}
            {closed.length > 0 && <ListHeading>Full or closed tonight</ListHeading>}
            {closed.map((r) => (
              <ShelterRow key={r.s.id} row={r} onPick={onPick} />
            ))}
          </>
        )}
        <StaffFooter onTestOn={onTestOn} />
      </div>
    </div>
  );
}

function ListHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="px-2.5 pt-3 pb-1 text-[13px] font-bold uppercase tracking-wide text-ink-2">
      {children}
    </h2>
  );
}

function ShelterRow({ row: { s, mi }, onPick }: { row: Row; onPick: (id: string) => void }) {
  const lv = levelOf(s.available);
  return (
    <button
      onClick={() => onPick(s.id)}
      className="w-full text-left flex items-center gap-3.5 px-2.5 py-3 rounded-card hover:bg-canvas"
    >
      <span
        className={`flex flex-col items-center justify-center shrink-0 w-[68px] h-14 rounded-xl leading-none ${
          lv === "full"
            ? "bg-sunk text-ink-2"
            : lv === "few"
              ? "bg-few-soft text-few"
              : "bg-open-soft text-open"
        }`}
      >
        {lv === "full" ? (
          <span className="text-[15px] font-bold">{s.accepting ? "Full" : "Closed"}</span>
        ) : (
          <>
            <span className="num text-[22px] font-extrabold">{s.available}</span>
            <span className="text-[11.5px] font-semibold mt-1">
              {s.available === 1 ? "bed free" : "beds free"}
            </span>
          </>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-[16px] leading-snug">{s.name}</span>
        <span className="block text-[13.5px] text-ink-2 truncate mt-0.5">
          {mi != null
            ? `${formatMiles(mi)} · ${walkMinutes(mi)} min walk`
            : s.checkin_time
              ? `Check-in ${s.checkin_time}`
              : s.address}
        </span>
      </span>
    </button>
  );
}

/** One place, and the single decision attached to it. */
function ShelterSheet({
  shelter: s,
  miles,
  busy,
  error,
  onClose,
  onReserve,
}: {
  shelter: Shelter;
  miles: number | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onReserve: (name: string) => void;
}) {
  // Asked here rather than in onboarding: at this point the name has an obvious
  // purpose, and it is remembered so a second hold never asks again.
  const [name, setName] = useState(() => (typeof window === "undefined" ? "" : readName()));
  const ready = name.trim().length > 0;
  const pullStart = useRef(0);
  const lv = levelOf(s.available);
  const tone =
    lv === "full" ? "text-ink-3" : lv === "few" ? "text-few" : "text-open";

  return (
    <div className="absolute inset-x-0 bottom-0 z-10 bg-surface rounded-t-sheet lift">
      {/* One control, three ways out: tap the bar, tap the X, or pull it down.
          touch-none hands the drag to us instead of the browser. */}
      <button
        onClick={onClose}
        onPointerDown={(e) => {
          pullStart.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          if (e.clientY - pullStart.current > 24) onClose();
        }}
        className="relative w-full h-11 grid place-items-center touch-none"
        aria-label="Back to the list"
      >
        <span className="w-9 h-1 rounded-full bg-line-2" />
        <span className="absolute right-3 top-2 grid place-items-center w-8 h-8 rounded-full bg-sunk text-ink-2">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" />
          </svg>
        </span>
      </button>

      <div className="px-5 pb-5">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[21px] font-semibold leading-tight">{s.name}</h2>
            <p className="text-[13.5px] text-ink-2 mt-1">{s.address}</p>
            {miles != null && (
              <p className="text-[12.5px] text-ink-3 mt-1">
                {formatMiles(miles)} away · about a {walkMinutes(miles)} minute walk
              </p>
            )}
          </div>
          <div className="text-right shrink-0">
            <div data-testid="sheet-available" className={`font-display num text-[38px] leading-none font-semibold ${tone}`}>
              {s.available}
            </div>
            <div className="text-[12px] text-ink-2 mt-1">of {s.total} beds free</div>
          </div>
        </div>

        <p className={`text-[13.5px] font-medium mt-3.5 ${tone}`}>
          {s.accepting ? LEVEL_TEXT[lv] : "Not taking people right now"}
          {s.checkin_time && lv !== "full" ? ` · check-in from ${s.checkin_time}` : ""}
        </p>
        {s.notes && <p className="text-[13px] text-ink-2 mt-2 leading-relaxed">{s.notes}</p>}

        {error && (
          <p className="mt-3.5 text-[13.5px] text-full bg-full-soft rounded-xl px-3.5 py-3">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          {s.available > 0 ? (
            <>
              <label className="block">
                <span className="text-[12.5px] font-medium text-ink-2">
                  First name, so staff can find your bed
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  autoComplete="given-name"
                  enterKeyHint="go"
                  placeholder="e.g. Marcus"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && ready && !busy) onReserve(name);
                  }}
                  className="mt-1.5 w-full h-[50px] px-3.5 rounded-xl bg-sunk border border-line
                             text-[15px] focus:border-line-2 focus:bg-surface outline-none
                             transition-colors"
                />
              </label>
              <button
                className="btn-primary w-full"
                onClick={() => onReserve(name)}
                disabled={busy || !ready}
              >
                {busy ? "Holding…" : "Hold a bed for 30 minutes"}
              </button>
            </>
          ) : (
            <div className="rounded-xl bg-canvas px-4 py-3.5 text-[13.5px] text-ink-2 text-center">
              {s.accepting
                ? "No beds here right now. Call — they sometimes free up."
                : "This shelter is closed to new people right now."}
            </div>
          )}
          <div className="flex gap-2.5">
            {s.phone && (
              <a className="btn-quiet flex-1" href={telHref(s.phone)}>
                Call
              </a>
            )}
            <a
              className="btn-quiet flex-1"
              href={directionsHref(s.lat, s.lng)}
              target="_blank"
              rel="noopener"
            >
              Directions
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
