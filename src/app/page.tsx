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
  setWantsLocation,
  telHref,
  wantsLocation,
  walkMinutes,
  type BedKind,
  type Coords,
  type Hold,
  type Shelter,
} from "@/lib/safestay";
import Onboarding, { LampMark } from "@/components/Onboarding";
import HoldTicket from "@/components/HoldTicket";

const ShelterMap = dynamic(() => import("@/components/ShelterMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#eceae6]" />,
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
      const live = r && r.status === "held" && new Date(r.expires_at) > new Date();
      if (id && !live) clearHoldId();
      if (cancelled) return;
      setKind(savedKind);
      if (live) setHold(r);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Onboarding runs once; this runs every visit. Without it a returning seeker
  // never gets asked for location again and silently loses all distances.
  const findMe = useCallback(async () => {
    const coords = await locate();
    if (coords) setMe(coords);
  }, []);

  useEffect(() => {
    if (!ready || !kind || me || !wantsLocation()) return;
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
    const { data } = await supabase.from("public_shelters").select("*").eq("kind", k);
    setShelters((data as Shelter[]) ?? []);
  }, []);

  // ---- live counts: someone else taking the last bed must show up here ----
  useEffect(() => {
    if (!kind) return;
    const refresh = () => loadShelters(kind);
    const ch = supabase
      .channel("beds")
      .on("postgres_changes", { event: "*", schema: "public", table: "reservations" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "bed_types" }, refresh)
      .subscribe();
    void refresh();
    return () => {
      supabase.removeChannel(ch);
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

  const openCount = shelters.reduce((n, s) => n + (s.available > 0 ? 1 : 0), 0);

  async function reserve(s: Shelter, name: string) {
    setBusy(true);
    setError(null);
    saveName(name);
    const { data, error: err } = await supabase.rpc("reserve_bed", {
      p_shelter: s.id,
      p_kind: s.kind,
      p_device: device.current,
      p_name: name.trim(),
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

  const expire = useCallback(() => {
    clearHoldId();
    setHold(null);
  }, []);

  if (!ready) return <Splash />;

  if (hold)
    return (
      <HoldTicket
        hold={hold}
        walkMins={me ? walkMinutes(milesBetween(me, hold)) : null}
        onCancel={release}
        onExpired={expire}
      />
    );

  if (!kind)
    return (
      <Onboarding
        onDone={(k) => {
          saveKind(k);
          setKind(k);
        }}
      />
    );

  const selected = shelters.find((s) => s.id === selectedId) ?? null;

  return (
    <main className="h-dvh flex flex-col overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 bg-surface border-b border-line z-10">
        <div className="flex items-center gap-2.5">
          <LampMark />
          <div>
            <div className="font-display text-[15px] font-semibold leading-none">SafeStay</div>
            <button
              onClick={() => {
                clearKind();
                setKind(null);
                setSelectedId(null);
                setShelters([]);
              }}
              className="mt-1 text-[13px] font-medium text-lamp underline underline-offset-2"
            >
              Showing {KIND_LABEL[kind].toLowerCase()} — change
            </button>
          </div>
        </div>
        <p className="text-[12.5px] text-ink-2 text-right leading-tight">
          <span className="num font-display text-[17px] font-semibold text-ink block leading-none">
            {openCount}
          </span>
          {openCount === 1 ? "place has room" : "places have room"}
        </p>
      </header>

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
            locating={locating}
            onPick={(id) => setSelectedId(id)}
            onRecenter={() => setRecenter((n) => n + 1)}
            onLocate={async () => {
              setWantsLocation(true);
              setLocating(true);
              await findMe();
              setLocating(false);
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
          <LampMark />
          <span className="font-display text-[17px] font-semibold">SafeStay</span>
        </div>
        {/* This splash is in the server-rendered HTML. On a browser too old to
            run the app it is all that ever appears, so the way out lives here.
            A plain <a>: /lite is raw HTML, not a page the router can load. */}
        <p className="appear-late mt-6 text-[14px]">
          <a href="/lite" className="underline text-ink-2">
            Not loading? Use the simple version
          </a>
        </p>
      </div>
    </div>
  );
}

/** The resting state: the map above, a scrollable list of places below. */
function ListSheet({
  rows,
  located,
  locating,
  onPick,
  onLocate,
  onRecenter,
}: {
  rows: { s: Shelter; mi: number | null }[];
  located: boolean;
  locating: boolean;
  onPick: (id: string) => void;
  onLocate: () => void;
  onRecenter: () => void;
}) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 max-h-[54%] bg-surface rounded-t-sheet lift flex flex-col">
      <div className="pt-2.5 pb-1 grid place-items-center shrink-0">
        <span className="w-9 h-1 rounded-full bg-line-2" />
      </div>
      <div className="px-5 pb-2.5 flex items-center justify-between gap-3 shrink-0">
        <h2 className="text-[13px] font-medium text-ink-2">
          {located ? "Closest first" : "All shelters"}
        </h2>
        <button
          onClick={located ? onRecenter : onLocate}
          disabled={locating}
          className="text-[12.5px] font-medium text-lamp disabled:text-ink-3"
        >
          {locating ? "Finding you…" : located ? "Where am I?" : "Use my location"}
        </button>
      </div>
      <div className="overflow-y-auto px-3 pb-5">
        {rows.length === 0 && (
          <p className="text-center text-[14px] text-ink-3 py-10 px-6">
            No shelters listed for this bed type yet.
          </p>
        )}
        {rows.map(({ s, mi }) => {
          const lv = levelOf(s.available);
          return (
            <button
              key={s.id}
              onClick={() => onPick(s.id)}
              className="w-full text-left flex items-center gap-3.5 px-2.5 py-3.5 rounded-card hover:bg-canvas"
            >
              <span
                className={`grid place-items-center shrink-0 w-12 h-12 rounded-[13px] font-display num font-semibold text-[19px] ${
                  lv === "full"
                    ? "bg-full-soft text-full"
                    : lv === "few"
                      ? "bg-few-soft text-few"
                      : "bg-open-soft text-open"
                }`}
              >
                {s.available}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-[15px] truncate">{s.name}</span>
                <span className="block text-[12.5px] text-ink-3 truncate mt-0.5">
                  {mi != null ? `${formatMiles(mi)} · ` : ""}
                  {s.checkin_time ? `check-in ${s.checkin_time}` : s.address}
                </span>
              </span>
              <span className="text-[12px] shrink-0 text-right leading-tight">
                {lv === "full" ? (
                  <span className="text-ink-3 font-medium">Full</span>
                ) : mi != null ? (
                  <span className="text-ink-2 num">{walkMinutes(mi)} min</span>
                ) : (
                  <span className={`font-medium ${lv === "few" ? "text-few" : "text-open"}`}>
                    {LEVEL_TEXT[lv]}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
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
  const lv = levelOf(s.available);
  const tone =
    lv === "full" ? "text-ink-3" : lv === "few" ? "text-few" : "text-open";

  return (
    <div className="absolute inset-x-0 bottom-0 z-10 bg-surface rounded-t-sheet lift">
      <button
        onClick={onClose}
        className="w-full pt-2.5 pb-1 grid place-items-center"
        aria-label="Back to the list"
      >
        <span className="w-9 h-1 rounded-full bg-line-2" />
      </button>

      <div className="px-5 pb-5 pt-1.5">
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
            <div className="text-[11px] text-ink-3 mt-1">of {s.total}</div>
          </div>
        </div>

        <p className={`text-[13.5px] font-medium mt-3.5 ${tone}`}>
          {LEVEL_TEXT[lv]}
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
              No beds here right now. Call — they sometimes free up.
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
