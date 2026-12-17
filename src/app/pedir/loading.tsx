export default function PedirLoading() {
  return (
    <div className="min-h-screen bg-[#FBF7F1] pb-24 text-[#2A1B2C]">
      <header className="bg-[#402B42] px-4 pb-6 pt-5 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 animate-pulse rounded-xl bg-white/15" />
            <div className="space-y-2">
              <div className="h-4 w-28 animate-pulse rounded-full bg-white/20" />
              <div className="h-2.5 w-36 animate-pulse rounded-full bg-white/10" />
            </div>
          </div>
          <div className="h-10 w-10 animate-pulse rounded-xl bg-white/10" />
        </div>
        <div className="mx-auto mt-5 max-w-5xl">
          <div className="h-12 w-full animate-pulse rounded-2xl bg-white/10" />
        </div>
        <div className="mx-auto mt-4 flex max-w-5xl gap-2 overflow-hidden">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-10 w-24 shrink-0 animate-pulse rounded-xl bg-white/10"
            />
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 pt-5">
        <div className="flex items-center justify-between">
          <div className="h-4 w-40 animate-pulse rounded-full bg-[#E7DCD1]" />
          <div className="h-8 w-24 animate-pulse rounded-xl bg-[#EFE5DB]" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div
              key={item}
              className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white"
            >
              <div className="h-32 w-full animate-pulse bg-[#EFE5DB]" />
              <div className="space-y-2.5 p-4">
                <div className="h-4 w-3/4 animate-pulse rounded-full bg-[#E7DCD1]" />
                <div className="h-3 w-1/2 animate-pulse rounded-full bg-[#EFE5DB]" />
                <div className="flex items-center justify-between pt-2">
                  <div className="h-5 w-16 animate-pulse rounded-full bg-[#EFE5DB]" />
                  <div className="h-9 w-24 animate-pulse rounded-xl bg-[#E7DCD1]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>

      <div
        role="status"
        aria-live="polite"
        className="sr-only"
      >
        Cargando la app de TropiGO...
      </div>
    </div>
  );
}
