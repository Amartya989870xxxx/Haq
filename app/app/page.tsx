import type { Metadata } from "next";
import { Assistant } from "@/components/assistant";

export const metadata: Metadata = { title: "Ask Haq" };

export default function Page() {
  return <Assistant />;
}
