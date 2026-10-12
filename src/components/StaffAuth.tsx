"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { BrandMark } from "@/components/Onboarding";
import Field from "@/components/Field";

/**
 * Sign in and create-account are the same two fields. Either way the next stop
 * is /admin, which asks for the shelter's details if the account has none yet.
 */
export default function StaffAuth({ mode }: { mode: "signin" | "join" }) {
  const router = useRouter();
  const joining = mode === "join";
  const [shelterName, setShelterName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: err } = joining
      ? // Kept on the account so the next screen can fill it in, even if they
        // have to confirm their email and come back later.
        await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { shelter_name: shelterName.trim(), address: address.trim(), phone: phone.trim() },
          },
        })
      : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err) return setError(err.message);
    // No session after sign-up means the project wants the email confirmed first.
    if (!data.session) return setCheckEmail(true);
    router.replace("/admin");
  }

  return (
    <main className="min-h-dvh grid place-items-center px-6 py-10">
      <form onSubmit={submit} className="w-full max-w-sm">
        <Link href="/" className="flex items-center gap-2 mb-7">
          <BrandMark />
          <span className="text-[17px] font-extrabold tracking-tight">
            SafeStay <span className="text-ink-2 font-medium">for shelters</span>
          </span>
        </Link>

        {checkEmail ? (
          <>
            <h1 className="text-[27px] font-extrabold leading-tight">Check your email</h1>
            <p className="text-[15px] text-ink-2 mt-2 leading-relaxed">
              We sent a link to <strong className="text-ink">{email}</strong>. Open it, then sign
              in here to add your shelter.
            </p>
            <Link href="/admin/login" className="btn-primary w-full mt-6">
              Go to sign in
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-[27px] font-extrabold leading-tight">
              {joining ? "List your shelter" : "Sign in"}
            </h1>
            <p className="text-[15px] text-ink-2 mt-2 leading-relaxed">
              {joining
                ? "Free, and it takes about two minutes. Tell us where you are, then make a login for your staff."
                : "Update your beds and see who’s on the way."}
            </p>

            <div className="mt-7 flex flex-col gap-3.5">
              {joining && (
                <Field
                  label="Shelter name"
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="organization"
                  value={shelterName}
                  onChange={(e) => setShelterName(e.target.value)}
                />
              )}
              {joining && (
                <Field
                  label="Street address"
                  hint="Include the city and state."
                  required
                  minLength={5}
                  maxLength={200}
                  autoComplete="street-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              )}
              {joining && (
                <Field
                  label="Shelter phone number"
                  type="tel"
                  required
                  minLength={7}
                  maxLength={30}
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              )}
              <Field
                label="Email"
                type="email"
                required
                value={email}
                autoComplete="username"
                onChange={(e) => setEmail(e.target.value)}
              />
              <Field
                label="Password"
                hint={joining ? "At least 8 characters." : undefined}
                type="password"
                required
                minLength={joining ? 8 : undefined}
                value={password}
                autoComplete={joining ? "new-password" : "current-password"}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <p role="alert" className="mt-3.5 text-[14px] text-full bg-full-soft rounded-xl px-3.5 py-3">
                {error}
              </p>
            )}

            <button className="btn-primary w-full mt-5" disabled={busy}>
              {busy ? "One moment…" : joining ? "Continue" : "Sign in"}
            </button>

            <p className="mt-6 text-[14px] text-ink-2 text-center">
              {joining ? "Already listed? " : "New here? "}
              <Link
                href={joining ? "/admin/login" : "/admin/join"}
                className="font-semibold text-brand underline underline-offset-2"
              >
                {joining ? "Sign in" : "List your shelter"}
              </Link>
            </p>
          </>
        )}
      </form>
    </main>
  );
}
