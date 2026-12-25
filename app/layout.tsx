import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Space_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
});

const spaceMono = Space_Mono({
  variable: "--font-mono",
  weight: ["400", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ScrimSync — Free Fire Custom & Scrims",
  description:
    "Free Fire custom lobby & scrims manager with Leader UID verification and encrypted Room Vault.",
  manifest: "/manifest.json",
  icons: {
    icon: "/uk-icon.svg",
    apple: "/uk-icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${spaceMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full flex flex-col bg-[#09080f] text-white font-[family-name:var(--font-sans)]">
        {children}
      </body>
    </html>
  );
}
