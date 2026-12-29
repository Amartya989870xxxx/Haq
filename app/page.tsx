import type { Metadata } from "next";
import { Landing } from "@/components/landing/landing";
import { Splash } from "@/components/landing/splash";

export const metadata: Metadata = {
  title: "Haq: know your rights, know your next step",
  description: "Haq is a prototype for understanding your rights in Hindi, Bengali or English. See it in a video and three fictional cases.",
};

// Wide screens get the landing page. Phones get a short splash that opens the assistant at /app, and the
// landing page once they come back here from it. The choice is made in CSS, so neither one flashes on the wrong screen.
export default function Page() {
  return (
    <>
      <Splash />
      <Landing />
    </>
  );
}
