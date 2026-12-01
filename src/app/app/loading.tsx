export default function AppLoading() {
  return (
    <div>
      <div className="h-8 w-48 animate-pulse rounded bg-border" />
      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {["employees", "departments", "pendingLeave", "openPostings"].map(
          (key) => (
            <div
              key={key}
              className="rounded-xl border border-border bg-surface p-4"
            >
              <div className="h-4 w-24 animate-pulse rounded bg-border" />
              <div className="mt-3 h-9 w-16 animate-pulse rounded bg-border" />
            </div>
          ),
        )}
      </dl>
    </div>
  );
}
