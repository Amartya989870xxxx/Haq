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
    "A prototype that explains the official rule when an airline cancels your flight and drafts the complaint, in Hindi, Bengali and English. See the recorded demo.",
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
