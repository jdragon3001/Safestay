import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/Onboarding";

export const metadata: Metadata = {
  title: "Privacy — SafeStay",
  description: "What SafeStay keeps about you, on the website and in the app, and why.",
};

// Linked from the App Store and Google Play listings. Plain words, because the
// people it is for are deciding whether to trust us with a first name tonight.
const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "If you are looking for a bed",
    body: [
      "You never make an account. We do not ask for your phone number, email, or last name.",
      "When you hold a bed we keep the first name you give, the type of bed, the shelter, and when the hold started and ended. The shelter's staff see that first name so they can find your bed at the door — including in a notification on their phone, which is delivered through Expo and Apple or Google.",
      "Your phone or browser keeps a random ID so it can find your hold again. It is not linked to who you are.",
      "If you let SafeStay use your location, it is used on your phone to sort shelters by distance. It is never sent to us or to shelters.",
      "If you tell us whether you got your bed, that answer is kept with the hold so we can see which shelters keep their word.",
    ],
  },
  {
    title: "If you work at a shelter",
    body: [
      "We keep your email address and password (encrypted) so you can sign in, and the shelter details you enter.",
      "If you allow notifications in the app, we keep a notification token for your phone so we can tell you when a bed is held. Signing out removes it.",
      "You can delete your account in the app at any time. If you are your shelter's only login, the shelter comes off the map.",
    ],
  },
  {
    title: "What we never do",
    body: [
      "We do not sell or share your information, show ads, or use tracking or analytics tools.",
      "Your information is stored with our database provider, Supabase, and push notifications are delivered through Expo, Apple, and Google.",
    ],
  },
];

export default function Privacy() {
  return (
    <main className="min-h-dvh bg-surface">
      <div className="max-w-2xl mx-auto px-5 py-10">
        <Link href="/" className="flex items-center gap-2 mb-8">
          <BrandMark />
          <span className="text-[17px] font-extrabold tracking-tight">SafeStay</span>
        </Link>
        <h1 className="text-[34px] font-extrabold leading-tight">Privacy</h1>
        <p className="text-[16px] text-ink-2 mt-3 leading-relaxed">
          SafeStay keeps as little about you as it can and still hold a bed for you. This covers the
          website and the SafeStay app for iPhone and Android.
        </p>
        {SECTIONS.map((s) => (
          <section key={s.title} className="mt-9">
            <h2 className="text-[20px] font-bold">{s.title}</h2>
            <ul className="mt-3 flex flex-col gap-3 list-disc pl-5 text-[15.5px] text-ink-2 leading-relaxed">
              {s.body.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
