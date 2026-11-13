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
// "?home" is the logo link from /find: they asked for this page, so let them stay.
const SKIP_FOR_RETURNING = `try{if(!/[?&]home\\b/.test(location.search)&&(localStorage.getItem(${JSON.stringify(PROFILE_KEY)})||localStorage.getItem(${JSON.stringify(HOLD_KEY)})))location.replace("/find")}catch(e){}`;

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

// Tiny copies of each step's real screen, so the steps show rather than tell.
const STEP_PREVIEWS = [
  <div key="who" className="text-left">
    <div className="text-[12px] font-bold uppercase tracking-wide text-ink-2">Who is staying?</div>
    <div className="mt-3 grid grid-cols-3 gap-2 text-[14px] font-semibold">
      <span className="rounded-lg border border-line py-2.5 text-center">A man</span>
      <span className="rounded-lg border-2 border-brand bg-brand-soft text-brand py-2.5 text-center">A woman</span>
      <span className="rounded-lg border border-line py-2.5 text-center">A family</span>
    </div>
  </div>,
  <div key="room" className="flex flex-col gap-2 text-left">
    {EXAMPLE.slice(0, 2).map((r) => (
      <div key={r.name} className="flex items-center gap-3">
        <span className="num grid place-items-center w-11 h-9 rounded-lg bg-open-soft text-open text-[16px] font-extrabold">
          {r.beds}
        </span>
        <span className="min-w-0">
          <span className="block text-[14px] font-semibold truncate">{r.name}</span>
          <span className="block text-[12px] text-ink-2">{r.sub}</span>
        </span>
      </div>
    ))}
  </div>,
  <div key="hold" className="flex items-center justify-between gap-3 text-left">
    <span>
      <span className="block text-[12px] font-bold uppercase tracking-wide text-brand">Bed held</span>
      <span className="num block text-[34px] font-extrabold leading-none mt-1.5">18:20</span>
      <span className="block text-[12.5px] text-ink-2 mt-1.5">Say &ldquo;Maria&rdquo; at the door</span>
    </span>
    <svg viewBox="0 0 44 44" className="w-14 h-14 shrink-0 -rotate-90" fill="none">
      <circle cx="22" cy="22" r="18" strokeWidth="5" className="stroke-sunk" />
      <circle cx="22" cy="22" r="18" strokeWidth="5" pathLength={1} strokeDasharray="1" strokeDashoffset="0.39" strokeLinecap="round" className="stroke-brand" />
    </svg>
  </div>,
];

export default function Landing() {
  return (
    <main className="bg-surface">
      <script dangerouslySetInnerHTML={{ __html: SKIP_FOR_RETURNING }} />

      {/* Header + hero fill exactly one screen, so the first view is only the pitch. */}
      <div className="relative min-h-[100svh] flex flex-col overflow-hidden">
      <div aria-hidden className="hero-grid absolute inset-0 pointer-events-none" />
      <header className="relative w-full max-w-5xl mx-auto flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <BrandMark />
          <span className="text-[17px] font-extrabold tracking-tight">SafeStay</span>
        </div>
        <Link href="/admin/login" className="text-[14px] font-semibold text-ink-2 py-2">
          Shelter sign in
        </Link>
      </header>

      {/* Hero: the one claim, the one button, and what the thing looks like. */}
      <section className="relative flex-1 w-full max-w-5xl mx-auto px-5 pt-8 pb-16 sm:pt-10 sm:pb-20 grid content-center gap-12 md:grid-cols-[1.1fr_0.9fr] md:items-center">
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
          <p className="mt-4 text-[14px] text-ink-2">
            Basic phone or slow connection?{" "}
            <a href="/lite" className="font-semibold text-brand underline underline-offset-2">
              Use the simple version
            </a>
          </p>
        </div>

        {/* A ten-second loop of the product doing its one job: route to the closest
            bed, hold it, and the count drops. Reduced motion shows the routed frame. */}
        <div className="relative">
        <div aria-hidden className="absolute left-1/2 top-1/2 -z-0 pointer-events-none">
          <span className="hero-glow" />
        </div>
        <div aria-hidden className="demo relative rounded-[22px] bg-canvas p-3 sm:p-4 lift">
          <div className="rounded-2xl bg-surface p-3">
            <DemoMap />
            <div className="px-2.5 pt-3 pb-1 text-[12px] font-bold uppercase tracking-wide text-ink-2">
              Has room tonight — closest first
            </div>
            {EXAMPLE.map((r, i) => (
              <div
                key={r.name}
                className={`flex items-center gap-3.5 px-2.5 py-2.5 rounded-xl ${i === 0 ? "demo-row" : ""}`}
              >
                <span
                  className={`flex flex-col items-center justify-center shrink-0 w-[68px] h-14 rounded-xl leading-none ${
                    r.beds ? "bg-open-soft text-open" : "bg-sunk text-ink-2"
                  }`}
                >
                  {r.beds ? (
                    <>
                      {i === 0 ? (
                        <span className="num grid text-[22px] font-extrabold">
                          <span className="demo-before [grid-area:1/1]">{r.beds}</span>
                          <span className="demo-after [grid-area:1/1]">{Number(r.beds) - 1}</span>
                        </span>
                      ) : (
                        <span className="num text-[22px] font-extrabold">{r.beds}</span>
                      )}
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
            <div className="btn-primary w-full mt-2 relative overflow-hidden grid">
              <span className="demo-before [grid-area:1/1]">Hold a bed for 30 minutes</span>
              <span className="demo-after [grid-area:1/1]">Bed held for you · 30 min</span>
              <span className="demo-timer absolute left-0 bottom-0 h-1 w-full bg-white/80" />
            </div>
          </div>
          <p className="text-center text-[12.5px] text-ink-2 mt-3">Example — not real shelters</p>
        </div>
        </div>
      </section>

      <a
        href="#how"
        className="hero-cue relative mx-auto mb-5 flex flex-col items-center gap-1 text-[13px] font-semibold text-ink-2 py-2"
      >
        How it works
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </a>
      </div>

      <section id="how" className="bg-canvas">
        <div className="max-w-5xl mx-auto px-5 py-20 sm:py-28">
          <h2 className="text-[28px] sm:text-[40px] font-extrabold tracking-tight">How it works</h2>
          <p className="text-[17px] text-ink-2 mt-2">Three steps, from a phone, with no account.</p>

          {/* The steps sit on one route line, the same green route the hero map draws. */}
          <ol className="relative mt-12 grid gap-10 md:grid-cols-3 md:gap-6">
            <span aria-hidden className="how-line hidden md:block absolute top-5 left-[16.67%] right-[16.67%] h-[3px] rounded-full" />
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative flex flex-col md:items-center md:text-center">
                <span className="num relative z-10 grid place-items-center w-10 h-10 rounded-full bg-brand text-white text-[17px] font-extrabold ring-[6px] ring-canvas">
                  {i + 1}
                </span>
                <div aria-hidden className="mt-6 w-full rounded-2xl bg-surface p-4 lift h-[148px] grid content-center">
                  {STEP_PREVIEWS[i]}
                </div>
                <h3 className="text-[19px] font-bold mt-6">{s.title}</h3>
                <p className="text-[15.5px] text-ink-2 mt-1.5 leading-relaxed max-w-[19rem]">{s.body}</p>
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


// Map tile in the house map style: white streets on grey, a park, you in blue,
// shelters as count pins. The route follows the streets to the closest open bed.
function DemoMap() {
  return (
    <svg viewBox="0 0 400 140" className="block w-full h-auto rounded-xl bg-sunk" fill="none">
      <rect x="168" y="12" width="58" height="46" rx="6" className="fill-open-soft" />
      <g stroke="#fff" strokeLinecap="round">
        <path d="M0 92 H400 M0 30 H400 M60 0 V140 M250 0 V140" strokeWidth="7" />
        <path d="M0 124 H400 M150 0 V140 M340 0 V140 M190 140 L400 4" strokeWidth="3.5" />
      </g>
      <path d="M90 92 H250 V40" pathLength={1} className="demo-route" />
      <circle cx="250" cy="30" r="20" className="demo-ring fill-brand" />
      <g className="font-sans text-[13px] font-extrabold" textAnchor="middle">
        <circle cx="250" cy="30" r="14" className="fill-brand" stroke="#fff" strokeWidth="2.5" />
        <text x="250" y="35" fill="#fff">9</text>
        <circle cx="340" cy="124" r="14" className="fill-brand" stroke="#fff" strokeWidth="2.5" />
        <text x="340" y="129" fill="#fff">4</text>
        <circle cx="372" cy="30" r="7" className="fill-ink-3" stroke="#fff" strokeWidth="2.5" />
      </g>
      <circle cx="90" cy="92" r="16" fill="rgba(26,115,232,.16)" />
      <circle cx="90" cy="92" r="7" fill="#1a73e8" stroke="#fff" strokeWidth="2.5" />
    </svg>
  );
}
