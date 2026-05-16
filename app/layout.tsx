import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "AI Insurance Claim Assessment Agent Demo",
  description: "Deterministic full-stack Next.js demo for insurance claim assessment.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

