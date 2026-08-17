import "./styles.css";
export const metadata = { title: "Kho tài liệu nội bộ" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="vi"><body>{children}</body></html>; }
