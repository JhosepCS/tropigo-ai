export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-56 animate-pulse rounded-full bg-[#E7DCD1] dark:bg-[#2E2432]" />
          <div className="h-3 w-72 max-w-full animate-pulse rounded-full bg-[#EFE5DB] dark:bg-[#241B27]" />
        </div>
        <div className="h-11 w-36 animate-pulse rounded-xl bg-[#E7DCD1] dark:bg-[#2E2432]" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-[#EDE4D7] bg-white p-4 dark:border-[#332837] dark:bg-[#1C1420]"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 animate-pulse rounded-full bg-[#EFE5DB] dark:bg-[#2E2432]" />
              <div className="h-9 w-9 animate-pulse rounded-xl bg-[#F4ECF5] dark:bg-[#332837]" />
            </div>
            <div className="mt-4 h-8 w-20 animate-pulse rounded-full bg-[#E7DCD1] dark:bg-[#2E2432]" />
            <div className="mt-2 h-3 w-32 animate-pulse rounded-full bg-[#EFE5DB] dark:bg-[#241B27]" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-3 rounded-2xl border border-[#EDE4D7] bg-white p-4 dark:border-[#332837] dark:bg-[#1C1420]">
          <div className="h-4 w-40 animate-pulse rounded-full bg-[#E7DCD1] dark:bg-[#2E2432]" />
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="flex items-center gap-3 rounded-xl border border-[#F1E8DE] p-3 dark:border-[#2E2432]"
            >
              <div className="h-10 w-10 animate-pulse rounded-xl bg-[#EFE5DB] dark:bg-[#2E2432]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-1/2 animate-pulse rounded-full bg-[#E7DCD1] dark:bg-[#2E2432]" />
                <div className="h-3 w-1/3 animate-pulse rounded-full bg-[#EFE5DB] dark:bg-[#241B27]" />
              </div>
              <div className="h-7 w-20 animate-pulse rounded-lg bg-[#EFE5DB] dark:bg-[#2E2432]" />
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-2xl border border-[#EDE4D7] bg-white p-4 dark:border-[#332837] dark:bg-[#1C1420]">
          <div className="h-4 w-32 animate-pulse rounded-full bg-[#E7DCD1] dark:bg-[#2E2432]" />
          {[0, 1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-12 w-full animate-pulse rounded-xl bg-[#F7F1EA] dark:bg-[#241B27]"
            />
          ))}
        </div>
      </div>

      <span className="sr-only">Cargando panel de TropiGO...</span>
    </div>
  );
}
