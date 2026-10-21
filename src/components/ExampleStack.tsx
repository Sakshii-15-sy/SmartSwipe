// A decorative fan of example cards for the landing and sign-in pages.
// The company and role are invented and the stack is labelled "Example", so
// it can't be mistaken for a real listing.
export default function ExampleStack() {
  return (
    <div className="group relative mx-auto h-[400px] w-[300px]" aria-hidden="true">
      <div className="absolute inset-0 origin-bottom-left -rotate-[9deg] rounded-3xl border border-line bg-paper opacity-70 shadow-card transition-transform duration-500 group-hover:-rotate-[13deg]" />
      <div className="absolute inset-0 origin-bottom-right rotate-[6deg] rounded-3xl border border-line bg-paper opacity-90 shadow-card transition-transform duration-500 group-hover:rotate-[9deg]" />

      <div className="absolute inset-0 flex flex-col rounded-3xl border border-line bg-paper p-5 shadow-lift transition-transform duration-500 group-hover:translate-x-3 group-hover:rotate-3">
        <span className="absolute -top-3 left-5 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-bold text-white">
          Example
        </span>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-cobalt-tint font-display text-lg font-bold text-cobalt-deep">
            N
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[17px] font-bold leading-tight">Data Analyst Intern</p>
            <p className="text-sm text-mute">Northwind Analytics · Pune</p>
          </div>
          <span className="flex h-12 w-12 items-center justify-center rounded-full border-[5px] border-ok font-display text-sm font-bold">
            86
          </span>
        </div>

        <div className="mt-3 flex gap-1.5">
          <span className="chip bg-fog text-ink-soft">Internship</span>
          <span className="chip bg-fog text-ink-soft">Hybrid</span>
          <span className="chip bg-fog text-ink-soft">Freshers welcome</span>
        </div>

        <p className="mt-4 text-[13px] font-bold">What you&apos;ll do</p>
        <ul className="mt-1.5 space-y-1.5 text-[13px] text-ink-soft">
          <li className="flex gap-2"><span className="mt-[7px] h-1 w-1 rounded-full bg-cobalt" />Build weekly dashboards in Power BI</li>
          <li className="flex gap-2"><span className="mt-[7px] h-1 w-1 rounded-full bg-cobalt" />Write SQL to answer product questions</li>
        </ul>
        <p className="mt-3 text-[13px] font-bold">What they&apos;re asking for</p>
        <ul className="mt-1.5 space-y-1.5 text-[13px] text-ink-soft">
          <li className="flex gap-2"><span className="mt-[7px] h-1 w-1 rounded-full bg-cobalt" />Comfortable with SQL and Excel</li>
        </ul>

        <div className="mt-auto flex flex-wrap gap-1.5">
          <span className="chip bg-ok-tint text-ok">✓ SQL</span>
          <span className="chip bg-ok-tint text-ok">✓ Python</span>
          <span className="chip bg-gap-tint text-gap">+ Power BI</span>
        </div>
      </div>
    </div>
  );
}
