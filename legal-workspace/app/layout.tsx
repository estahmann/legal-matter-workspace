import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Legal Workspaces",
  description: "An independent workspace for in-house legal teams.",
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
