import Link from "next/link";
import { Logo } from "@/components/Logo";
import ExampleStack from "@/components/ExampleStack";

const POINTS = [
  {
    title: "Real listings only",
    body: "Jobs come from company careers pages and Google Jobs, each marked with how far we could verify it.",
  },
  {
    title: "A match you can read",
    body: "See the skills you already have and the ones to learn, instead of a mystery score.",
  },
  {
    title: "You stay in charge",
    body: "Swipe right and we draft the cover letter and resume tips. You edit, then apply on the company's site.",
  },
];

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5">
      <header className="flex items-center justify-between py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <Link href="/login" className="btn btn-quiet">Log in</Link>
          <Link href="/signup" className="btn btn-primary hidden sm:inline-flex">Sign up</Link>
        </div>
      </header>

      <section className="grid flex-1 items-center gap-12 py-10 md:grid-cols-[1.1fr_1fr] md:py-16">
        <div>
          <h1 className="text-balance text-[2.5rem] font-extrabold leading-[1.06] sm:text-[3.4rem]">
            Swipe right on the job. We&apos;ll draft the letter.
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-ink-soft">
            Upload your resume once. SmartSwipe lines up openings that fit you,
            shows exactly where you stand against each one, and prepares your
            application when you swipe.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="btn btn-primary px-6 py-3 text-base">
              Create a free account
            </Link>
            <Link href="/login" className="btn btn-quiet px-6 py-3 text-base">
              Log in
            </Link>
          </div>
        </div>

        <div className="py-6">
          <ExampleStack />
        </div>
      </section>

      <section className="grid gap-4 pb-14 sm:grid-cols-3" aria-label="Why SmartSwipe">
        {POINTS.map((p) => (
          <div key={p.title} className="panel p-5">
            <h2 className="text-base font-bold">{p.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-mute">{p.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
