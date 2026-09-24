import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tài liệu được chia sẻ",
  referrer: "no-referrer",
  robots: { index: false, follow: false, nocache: true },
};

export default function ShortShareLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
