"use client";

import { useEffect, useState } from "react";

// Next.js keeps a page that was left, only hidden, and the video would go on talking.
// A fresh player takes its place, so it is silent and ready when the person comes back.
export function Player({ src }: { src: string }) {
  const [visit, setVisit] = useState(0);
  useEffect(() => () => setVisit((now) => now + 1), []);
  return <iframe key={visit} src={src} title="Haq product demonstration video" allow="autoplay; fullscreen" allowFullScreen className="size-full" />;
}
