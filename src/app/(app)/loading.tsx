export default function AppLoading() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="space-y-2 border-b border-[#E7E3DA] pb-5">
        <div className="h-5 w-44 rounded-full bg-[#EAE6DD]" />
        <div className="h-8 w-72 rounded-xl bg-[#EAE6DD]" />
        <div className="h-4 w-96 max-w-full rounded-lg bg-[#F1EEE7]" />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border border-[#E7E3DA] bg-white p-5"
          >
            <div className="h-3 w-24 rounded bg-[#EAE6DD]" />
            <div className="mt-3 h-7 w-20 rounded bg-[#F1EEE7]" />
          </div>
        ))}
      </div>

      <div className="h-64 rounded-2xl border border-[#E7E3DA] bg-white" />
    </div>
  );
}
