"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { BrandMark } from "@/components/Onboarding";
import { KIND_LABEL, type BedKind } from "@/lib/safestay";

type Row = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  approved: boolean;
  accepting: boolean;
  created_at: string;
  contact_email: string | null;
  beds: number;
};

type Report = {
  shelter_id: string;
  guest_name: string;
  kind: BedKind;
  reported_at: string;
  staff_status: "held" | "arrived" | "cancelled" | "expired";
};

// What the shelter's own staff recorded for the hold the person is complaining about.
const STAFF_SAID: Record<Report["staff_status"], string> = {
  arrived: "staff marked them arrived",
  expired: "staff marked a no-show, or never checked them in",
  held: "staff had not checked them in",
  cancelled: "hold was released",
};

/** The platform owner's desk: every shelter, with the ones waiting on top. */
export default function Platform() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, r] = await Promise.all([
      supabase.rpc("platform_shelters"),
      supabase.rpc("platform_no_bed_reports"),
    ]);
    // An empty list and a failed load must not look the same on this page.
    const err = s.error ?? r.error;
    setError(err ? `Could not load: ${err.message}` : null);
    if (err) return;
    setRows((s.data as Row[]) ?? []);
    setReports((r.data as Report[]) ?? []);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return router.replace("/admin/login");
      // The server refuses everyone else anyway; this only picks the right screen.
      const { data: allowed } = await supabase.rpc("is_platform_admin");
      if (!allowed) return router.replace("/admin");
      load();
    })();
  }, [router, load]);

  async function setApproved(r: Row, approved: boolean) {
    if (!approved && !confirm(`Take ${r.name} off the map? People will no longer see it.`)) return;
    const { error: err } = await supabase.rpc("set_shelter_approved", {
      p_shelter: r.id,
      p_approved: approved,
    });
    if (err) return setError(`Could not save: ${err.message}`);
    load();
  }

  if (!rows)
    return (
      <div className="min-h-dvh grid place-items-center px-6 text-center">
        {error ? <p role="alert" className="text-full">{error}</p> : <BrandMark />}
      </div>
    );

  const reportsFor = (r: Row) => reports.filter((x) => x.shelter_id === r.id);
  const waiting = rows.filter((r) => !r.approved);
  // Shelters that turned the most people away come first.
  const live = rows
    .filter((r) => r.approved)
    .sort((a, b) => reportsFor(b).length - reportsFor(a).length);

  return (
    <main className="min-h-dvh">
      <header className="bg-surface border-b border-line">
        <div className="max-w-3xl mx-auto flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2">
            <BrandMark />
            <span className="text-[16px] font-extrabold tracking-tight">
              SafeStay <span className="text-ink-2 font-medium">platform</span>
            </span>
          </div>
          <button
            className="text-[14px] text-ink-2 hover:text-ink px-2 py-2"
            onClick={async () => {
              await supabase.auth.signOut();
              router.replace("/admin/login");
            }}
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-5 py-7">
        {error && (
          <p role="alert" className="mb-5 text-[14px] text-full bg-full-soft rounded-xl px-3.5 py-3">
            {error}
          </p>
        )}
        <Group title={`Waiting for you (${waiting.length})`}>
          {waiting.length === 0 ? (
            <p className="bg-surface border border-line rounded-card px-5 py-8 text-center text-[14px] text-ink-2">
              No new shelters are waiting.
            </p>
          ) : (
            waiting.map((r) => <Card key={r.id} row={r} reports={reportsFor(r)} onSet={setApproved} />)
          )}
        </Group>

        <Group title={`On the map (${live.length})`}>
          {live.length === 0 ? (
            <p className="bg-surface border border-line rounded-card px-5 py-8 text-center text-[14px] text-ink-2">
              No shelters are live yet.
            </p>
          ) : (
            live.map((r) => <Card key={r.id} row={r} reports={reportsFor(r)} onSet={setApproved} />)
          )}
        </Group>
      </div>
    </main>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-9">
      <h2 className="text-[13px] font-bold uppercase tracking-wide text-ink-2 mb-3">{title}</h2>
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  );
}

function Card({
  row: r,
  reports,
  onSet,
}: {
  row: Row;
  reports: Report[];
  onSet: (r: Row, approved: boolean) => void;
}) {
  return (
    <div className="bg-surface border border-line rounded-card px-4 py-4 flex items-start gap-4 flex-wrap">
      <div className="min-w-0 flex-1 basis-64">
        <div className="text-[17px] font-bold leading-snug">{r.name}</div>
        <a
          className="block text-[14px] text-brand underline underline-offset-2 mt-0.5"
          href={`https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}`}
          target="_blank"
          rel="noopener"
        >
          {r.address} — check the pin
        </a>
        <p className="text-[13.5px] text-ink-2 mt-1.5 leading-relaxed">
          {r.beds} beds
          {r.approved && !r.accepting ? " · closed right now" : ""}
          {" · signed up "}
          {new Date(r.created_at).toLocaleDateString()}
          <br />
          {[r.contact_email, r.phone].filter(Boolean).join(" · ") || "No contact details"}
        </p>
        {reports.length > 0 && (
          <div className="mt-3 rounded-xl bg-full-soft px-3.5 py-3" data-testid="no-bed-reports">
            <p className="text-[14px] font-bold text-full">
              {reports.length === 1
                ? "1 person was told there was no bed"
                : `${reports.length} people were told there was no bed`}{" "}
              <span className="font-medium">(last 90 days)</span>
            </p>
            <ul className="mt-1.5 text-[13.5px] text-ink leading-relaxed">
              {reports.slice(0, 5).map((x) => (
                <li key={x.reported_at + x.guest_name}>
                  {new Date(x.reported_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                  {" — "}
                  {x.guest_name}, {KIND_LABEL[x.kind].toLowerCase()} ({STAFF_SAID[x.staff_status]})
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {r.approved ? (
        <button className="btn-quiet" onClick={() => onSet(r, false)}>
          Take off the map
        </button>
      ) : (
        <button className="btn-primary" onClick={() => onSet(r, true)}>
          Approve
        </button>
      )}
    </div>
  );
}
