"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Field from "@/components/Field";

/** Turns a typed address into a map position, or null if nothing matches. Throws if the lookup itself is down. */
async function findOnMap(address: string): Promise<{ lat: number; lng: number } | null> {
  // ponytail: OpenStreetMap's free lookup, about one request a second for the
  // whole site. Fine for sign-ups; swap for a paid geocoder if they get heavy.
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(address)}`,
  );
  if (!res.ok) throw new Error(`lookup ${res.status}`);
  const [hit] = (await res.json()) as { lat: string; lon: string }[];
  return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
}

const BEDS = [
  { key: "male", label: "Men’s beds" },
  { key: "female", label: "Women’s beds" },
  { key: "family", label: "Family rooms" },
] as const;

/** The whole of sign-up after the login exists: one screen, six things to type. */
export default function ShelterSetup({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [checkin, setCheckin] = useState("");
  const [notes, setNotes] = useState("");
  const [beds, setBeds] = useState({ male: "", female: "", family: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Name, address and phone were already asked when the login was made; don't ask twice.
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const given = data.user?.user_metadata ?? {};
      const fill = (v: unknown) => (typed: string) => typed || (typeof v === "string" ? v : "");
      setName(fill(given.shelter_name));
      setAddress(fill(given.address));
      setPhone(fill(given.phone));
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const count = (k: keyof typeof beds) => Number(beds[k]) || 0;
    if (count("male") + count("female") + count("family") === 0) {
      return setError("Enter how many beds you have in at least one box.");
    }
    setBusy(true);
    const spot = await findOnMap(address).catch(() => "down" as const);
    if (spot === "down") {
      setBusy(false);
      return setError("The address lookup is busy. Wait a few seconds and press the button again.");
    }
    if (!spot) {
      setBusy(false);
      return setError(
        "We couldn’t find that address. Write it with the city and state, like “123 Main St, Springfield, IL”.",
      );
    }
    const { error: err } = await supabase.rpc("register_shelter", {
      p_name: name,
      p_address: address,
      p_lat: spot.lat,
      p_lng: spot.lng,
      p_phone: phone,
      p_checkin: checkin,
      p_notes: notes,
      p_male: count("male"),
      p_female: count("female"),
      p_family: count("family"),
    });
    setBusy(false);
    if (err) return setError(err.message);
    onDone();
  }

  return (
    <main className="min-h-dvh px-6 py-10">
      <form onSubmit={submit} className="w-full max-w-md mx-auto">
        <h1 className="text-[27px] font-extrabold leading-tight">Tell us about your shelter</h1>
        <p className="text-[15px] text-ink-2 mt-2 leading-relaxed">
          This is what people looking for a bed will see. You can change bed counts any time.
        </p>

        <div className="mt-7 flex flex-col gap-3.5">
          <Field label="Shelter name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <Field
            label="Street address"
            hint="Include the city and state so we can put you on the map."
            required
            maxLength={200}
            autoComplete="street-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <Field
            label="Shelter phone number"
            hint="People call this when you are full."
            type="tel"
            required
            minLength={7}
            maxLength={30}
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Field
            label="Check-in time (optional)"
            hint="For example: 7:00 PM"
            maxLength={30}
            value={checkin}
            onChange={(e) => setCheckin(e.target.value)}
          />
          <Field
            label="Anything people should know (optional)"
            hint="For example: meals served, pets welcome, ID not needed."
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <fieldset className="mt-7">
          <legend className="text-[15px] font-bold">How many beds do you have?</legend>
          <p className="text-[12.5px] text-ink-2 mt-0.5">Leave a box empty if you don’t offer that kind.</p>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {BEDS.map((b) => (
              <Field
                key={b.key}
                label={b.label}
                type="number"
                inputMode="numeric"
                min={0}
                max={2000}
                placeholder="0"
                value={beds[b.key]}
                onChange={(e) => setBeds((prev) => ({ ...prev, [b.key]: e.target.value }))}
              />
            ))}
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="mt-4 text-[14px] text-full bg-full-soft rounded-xl px-3.5 py-3">
            {error}
          </p>
        )}

        <button className="btn-primary w-full mt-6" disabled={busy}>
          {busy ? "Setting you up…" : "Create my shelter"}
        </button>
        <p className="text-[13px] text-ink-2 text-center mt-3">
          Free. We check each new shelter before it appears on the map.
        </p>
      </form>
    </main>
  );
}
