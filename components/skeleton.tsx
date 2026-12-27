// Same shape as the finished answer, so nothing jumps when it arrives.
const line = "shimmer h-4 rounded-full";

export function AnswerSkeleton({ label }: { label: string }) {
  return (
    <div className="appear">
      <p role="status" className="text-slate">{label}</p>
      <div aria-hidden="true" className="mt-4 space-y-8">
        <div className="space-y-3.5">
          <div className="shimmer h-7 w-48 rounded-full" />
          <div className={`${line} w-full`} />
          <div className={`${line} w-11/12`} />
          <div className={`${line} w-3/4`} />
        </div>
        <div className="space-y-4">
          {["w-4/5", "w-2/3", "w-3/4"].map((width) => (
            <div key={width} className="flex items-center gap-3">
              <div className="shimmer size-6 shrink-0 rounded-full" />
              <div className={`${line} ${width}`} />
            </div>
          ))}
        </div>
        <div className="surface space-y-4 p-5">
          <div className="flex justify-between">
            <div className="shimmer h-6 w-36 rounded-full" />
            <div className="shimmer h-6 w-24 rounded-full" />
          </div>
          <div className={`${line} w-1/3`} />
          <div className={`${line} w-full`} />
          <div className={`${line} w-5/6`} />
        </div>
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto flex h-dvh max-w-3xl flex-col justify-between p-5" aria-hidden="true">
      <div className="shimmer h-9 w-28 rounded-full" />
      <div className="shimmer h-40 rounded-3xl" />
    </div>
  );
}
