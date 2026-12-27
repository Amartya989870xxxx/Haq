import type { Metadata } from "next";
import { Landing } from "@/components/landing/landing";
import { Splash } from "@/components/landing/splash";

export const metadata: Metadata = {
  title: "Haq: know your rights, know your next step",
  description: "Understand your rights, find the right authority, and take action with confidence. Ask Haq by voice or text in Hindi, Bengali or English.",
};

// Wide screens get the landing page. Phones get a short splash that opens the assistant at /app.
// The choice is made in CSS, so neither one flashes on the wrong screen.
export default function Page() {
  return (
    <>
      <Splash />
      <Landing />
    </>
  );
}
