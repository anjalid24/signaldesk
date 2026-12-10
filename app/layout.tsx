import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SignalDesk: AI research desk for first-time Indian investors",
  description: "Three AI analysts debate NSE stocks, a judge commits to probability forecasts, and every claim is checked against its source. Education, not investment advice.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
