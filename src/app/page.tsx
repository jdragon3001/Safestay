import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/Onboarding";
import { HOLD_KEY, PROFILE_KEY } from "@/lib/safestay";

export const metadata: Metadata = {
  title: "SafeStay — find a shelter bed tonight",
  description:
    "See which shelters near you have a free bed right now and hold one for 30 minutes while you get there. Free, no account. Shelters can list their beds for free.",
  openGraph: {
    title: "SafeStay — find a shelter bed tonight",
    description:
      "See which shelters near you have a free bed right now, and hold one for 30 minutes.",
    type: "website",
  },
};

// Someone who has used SafeStay before is here for a bed, not an explanation.
// Runs before the page paints, so they never see this screen flash past.
const SKIP_FOR_RETURNING = `try{if(localStorage.getItem(${JSON.stringify(PROFILE_KEY)})||localStorage.getItem(${JSON.stringify(HOLD_KEY)}))location.replace("/find")}catch(e){}`;

const STEPS = [
  {
    title: "Say who is staying",
    body: "A man, a woman, or a family. That is the only question we ask up front.",
  },
  {
    title: "See who has room",
    body: "A map and a list show every shelter with a free bed right now, closest first.",
  },
  {
    title: "Hold a bed for 30 minutes",
    body: "The bed is kept for you while you get there. Give your first name at the door.",
  },
];

const EXAMPLE = [
  { beds: "9", name: "Downtown Night Shelter", sub: "0.6 mi · 12 min walk" },
  { beds: "4", name: "Eastside Family Center", sub: "0.9 mi · 18 min walk" },
  { beds: null, name: "Harbor House", sub: "1.4 mi · 28 min walk" },
];

export default function Landing() {
  return (
    <main className="bg-surface">
      <script dangerouslySetInnerHTML={{ __html: SKIP_FOR_RETURNING }} />

      <header className="max-w-5xl mx-auto flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <BrandMark />
          <span className="text-[17px] font-extrabold tracking-tight">SafeStay</span>
        </div>
        <Link href="/admin/login" className="text-[14px] font-semibold text-ink-2 py-2">
          Shelter sign in
        </Link>
      </header>

      {/* Hero: the one claim, the one button, and what the thing looks like. */}
      <section className="max-w-5xl mx-auto px-5 pt-8 pb-16 sm:pt-16 sm:pb-24 grid gap-12 md:grid-cols-[1.1fr_0.9fr] md:items-center">
        <div>
          <h1 className="text-[42px] sm:text-[60px] font-extrabold leading-[1.02] tracking-[-0.025em]">
            Find a shelter bed <span className="text-brand">tonight.</span>
          </h1>
          <p className="text-[18px] text-ink-2 mt-5 leading-relaxed max-w-[34rem]">
            SafeStay shows which shelters near you have a free bed right now, and holds one for
            you for 30 minutes while you get there. It&apos;s free, and you don&apos;t need an
            account.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-3.5">
            <Link href="/find" className="btn-primary min-h-[60px] px-8 text-[18px]">
              Find a bed now
            </Link>
            <Link
              href="/admin/join"
              className="text-[15px] font-semibold text-brand underline underline-offset-4 py-3 text-center"
            >
              I run a shelter
            </Link>
          </div>
        </div>

        <div aria-hidden className="rounded-[22px] bg-canvas p-3 sm:p-4 lift">
          <div className="rounded-2xl bg-surface p-3">
            <div className="px-2.5 pt-2 pb-1 text-[12px] font-bold uppercase tracking-wide text-ink-2">
              Has room tonight — closest first
            </div>
            {EXAMPLE.map((r) => (
              <div key={r.name} className="flex items-center gap-3.5 px-2.5 py-3">
                <span
                  className={`flex flex-col items-center justify-center shrink-0 w-[68px] h-14 rounded-xl leading-none ${
                    r.beds ? "bg-open-soft text-open" : "bg-sunk text-ink-2"
                  }`}
                >
                  {r.beds ? (
                    <>
                      <span className="num text-[22px] font-extrabold">{r.beds}</span>
                      <span className="text-[11.5px] font-semibold mt-1">beds free</span>
                    </>
                  ) : (
                    <span className="text-[15px] font-bold">Full</span>
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-[16px] leading-snug">{r.name}</span>
                  <span className="block text-[13.5px] text-ink-2 mt-0.5">{r.sub}</span>
                </span>
              </div>
            ))}
            <div className="btn-primary w-full mt-2">Hold a bed for 30 minutes</div>
          </div>
          <p className="text-center text-[12.5px] text-ink-2 mt-3">Example — not real shelters</p>
        </div>
      </section>

      <section className="bg-canvas">
        <div className="max-w-5xl mx-auto px-5 py-16 sm:py-20">
          <h2 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight">How it works</h2>
          <ol className="mt-9 grid gap-9 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="num block text-[44px] font-extrabold leading-none text-brand">
                  {i + 1}
                </span>
                <h3 className="text-[19px] font-bold mt-3">{s.title}</h3>
                <p className="text-[15.5px] text-ink-2 mt-1.5 leading-relaxed">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-5 py-16 sm:py-24 grid gap-6 md:grid-cols-2">
        <div className="rounded-[22px] border border-line p-7 sm:p-9">
          <h2 className="text-[24px] font-extrabold tracking-tight">If you need a bed</h2>
          <ul className="mt-5 flex flex-col gap-3 text-[16px] leading-relaxed">
            <li>Free. Always.</li>
            <li>No account, no password, no phone number.</li>
            <li>We only ask a first name, so staff can find your bed.</li>
            <li>Sharing your location is your choice. It works without it.</li>
            <li>Works on any phone with a web browser.</li>
          </ul>
          <Link href="/find" className="btn-primary mt-7">
            Find a bed now
          </Link>
        </div>

        <div className="rounded-[22px] bg-brand-soft p-7 sm:p-9">
          <h2 className="text-[24px] font-extrabold tracking-tight">If you run a shelter</h2>
          <ul className="mt-5 flex flex-col gap-3 text-[16px] leading-relaxed">
            <li>Free for every shelter.</li>
            <li>Listing takes about two minutes: name, address, number of beds.</li>
            <li>Update your bed counts with one tap as people arrive.</li>
            <li>See who is on the way, by first name.</li>
            <li>One switch to say you are not accepting people.</li>
          </ul>
          <Link href="/admin/join" className="btn-primary mt-7">
            List your shelter
          </Link>
          <p className="text-[14px] text-ink-2 mt-4">
            Already listed?{" "}
            <Link href="/admin/login" className="font-semibold text-brand underline underline-offset-2">
              Sign in
            </Link>
          </p>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="max-w-5xl mx-auto px-5 py-7 flex items-center justify-between gap-4 text-[14px] text-ink-2">
          <span className="flex items-center gap-2">
            <BrandMark />
            SafeStay
          </span>
          <Link href="/find" className="font-semibold text-brand underline underline-offset-2">
            Find a bed now
          </Link>
        </div>
      </footer>
    </main>
  );
}
