export default function MerchantAccessLoading() {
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
              TropiGO
            </span>
          </div>
          <div className="h-7 w-20 animate-pulse rounded-full bg-[#EAF3EC]" />
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        <div className="rounded-2xl border border-[#EDE4D7] bg-white p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="h-5 w-48 max-w-full animate-pulse rounded-full bg-[#E7DCD1]" />
              <div className="h-3 w-32 animate-pulse rounded-full bg-[#EFE5DB]" />
            </div>
            <div className="h-9 w-24 animate-pulse rounded-xl bg-[#EAF3EC]" />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-14 animate-pulse rounded-xl bg-[#F7F1EA]"
              />
            ))}
          </div>
        </div>

        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-[#EDE4D7] bg-white p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="h-4 w-36 animate-pulse rounded-full bg-[#E7DCD1]" />
              <div className="h-6 w-24 animate-pulse rounded-full bg-[#FDF2CC]" />
            </div>
            <div className="mt-3 space-y-2">
              <div className="h-3 w-3/4 animate-pulse rounded-full bg-[#EFE5DB]" />
              <div className="h-3 w-1/2 animate-pulse rounded-full bg-[#EFE5DB]" />
            </div>
            <div className="mt-4 flex gap-2">
              <div className="h-11 flex-1 animate-pulse rounded-xl bg-[#EAF3EC]" />
              <div className="h-11 flex-1 animate-pulse rounded-xl bg-[#F7F1EA]" />
            </div>
          </div>
        ))}
      </div>

      <span className="sr-only">Cargando panel de cocina...</span>
    </main>
  );
}
