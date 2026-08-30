"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { LampMark } from "@/components/Onboarding";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err) return setError(err.message);
    router.replace("/admin");
  }

  return (
    <main className="min-h-dvh grid place-items-center px-6 py-10">
      <form onSubmit={submit} className="w-full max-w-sm">
        <div className="flex items-center gap-2.5 mb-7">
          <LampMark />
          <span className="font-display text-[17px] font-semibold tracking-tight">
            SafeStay <span className="text-ink-3 font-normal">for shelters</span>
          </span>
        </div>
        <h1 className="font-display text-[27px] font-semibold leading-tight">Sign in</h1>
        <p className="text-[14px] text-ink-2 mt-2">Update your beds and see who&apos;s on the way.</p>

        <div className="mt-7 flex flex-col gap-3">
          <Field
            label="Email"
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="username"
          />
          <Field
            label="Password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
        </div>

        {error && (
          <p className="mt-3.5 text-[13.5px] text-full bg-full-soft rounded-xl px-3.5 py-3">
            {error}
          </p>
        )}

        <button className="btn-primary w-full mt-5" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>

        <p className="mt-6 text-[12.5px] text-ink-3 leading-relaxed bg-canvas border border-line rounded-xl px-3.5 py-3">
          Demo logins: <code className="text-ink-2">shelter1@safestay.demo</code> …{" "}
          <code className="text-ink-2">shelter5@safestay.demo</code>, password{" "}
          <code className="text-ink-2">demo1234</code>
        </p>
      </form>
    </main>
  );
}

function Field({
  label,
  type,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  return (
    <label className="block">
      <span className="text-[12.5px] font-medium text-ink-2">{label}</span>
      <input
        type={type}
        required
        value={value}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full h-[50px] px-3.5 rounded-xl bg-sunk border border-line text-[15px]
                   focus:border-line-2 focus:bg-surface outline-none transition-colors"
      />
    </label>
  );
}
