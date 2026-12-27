import type { Metadata, Viewport } from "next";
import { Anek_Bangla, Anek_Devanagari, Anek_Latin } from "next/font/google";
import "./globals.css";

// One type family drawn for all three scripts.
const latin = Anek_Latin({ variable: "--font-latin", subsets: ["latin"] });
const devanagari = Anek_Devanagari({ variable: "--font-devanagari", subsets: ["devanagari"], preload: false });
const bangla = Anek_Bangla({ variable: "--font-bangla", subsets: ["bengali"], preload: false });

export const metadata: Metadata = {
  title: "Haq: know your rights, in your language",
  description:
    "Say what happened in Hindi, Bengali or English. Haq explains what you are owed when an airline cancels your flight, with the official source and a complaint letter.",
  applicationName: "Haq",
};

export const viewport: Viewport = {
  themeColor: "#fbfaf7",
  interactiveWidget: "resizes-content", // keeps the message box above the phone keyboard
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${latin.variable} ${devanagari.variable} ${bangla.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
