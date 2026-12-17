export default function RiderAccessLoading() {
  return (
    <main
      role="status"
      aria-live="polite"
      className="min-h-screen bg-[#FAF7F2] pb-10 text-[#2A1B2C]"
    >
      <header className="border-b border-[#EDE4D7] bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5C22B] text-[12px] font-bold text-[#402B42]">
              TG
            </span>
            <span className="font-display text-[15px] font-bold tracking-tight text-[#2A1B2C]">
              TropiGO Driver
            </span>
          </div>
          <div className="h-7 w-24 animate-pulse rounded-full bg-[#EAF3EC]" />
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        <div className="rounded-2xl border border-[#EDE4D7] bg-white p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 animate-pulse rounded-2xl bg-[#E7DCD1]" />
              <div className="space-y-2">
                <div className="h-5 w-40 animate-pulse rounded-full bg-[#E7DCD1]" />
                <div className="h-3 w-28 animate-pulse rounded-full bg-[#EFE5DB]" />
              </div>
            </div>
            <div className="h-10 w-24 animate-pulse rounded-xl bg-[#EAF3EC]" />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-20 animate-pulse rounded-xl bg-[#F7F1EA]"
              />
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="h-4 w-44 animate-pulse rounded-full bg-[#E7DCD1]" />
            <div className="h-8 w-24 animate-pulse rounded-xl bg-[#FDF2CC]" />
          </div>
          <div className="mt-4 space-y-3">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="rounded-xl border border-[#F1E8DE] p-3"
              >
                <div className="h-4 w-1/2 animate-pulse rounded-full bg-[#E7DCD1]" />
                <div className="mt-2 h-3 w-3/4 animate-pulse rounded-full bg-[#EFE5DB]" />
                <div className="mt-3 flex gap-2">
                  <div className="h-11 flex-1 animate-pulse rounded-xl bg-[#EAF3EC]" />
                  <div className="h-11 w-28 animate-pulse rounded-xl bg-[#F7F1EA]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <span className="sr-only">Cargando panel del repartidor...</span>
    </main>
  );
}
