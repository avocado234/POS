export default function AppLoadingSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="กำลังโหลดข้อมูล">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-5 w-36 animate-pulse rounded-md bg-slate-200" />
          <div className="h-3.5 w-48 animate-pulse rounded-md bg-slate-100" />
        </div>
        <div className="h-10 w-24 animate-pulse rounded-xl bg-slate-200" />
      </div>

      <div className="h-11 w-full animate-pulse rounded-xl bg-slate-200" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white"
          >
            <div className="h-28 w-full animate-pulse bg-slate-100" />
            <div className="space-y-2 p-3">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
              <div className="flex justify-between">
                <div className="h-4 w-12 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-12 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
