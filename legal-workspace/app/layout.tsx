import type { Metadata } from "next";
import "@fontsource-variable/source-serif-4";
import "./globals.css";

export const metadata: Metadata = {
  title: "Legal Workspaces",
  description:
    "Your matters, contracts and deadlines, as you left them. New work logged as it arrives, finished work cleared away.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
