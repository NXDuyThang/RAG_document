import "./styles.css";
import "./workspace.css";
import "./workspace-theme.css";
import "./color-theme.css";
import { THEME_BOOTSTRAP_SCRIPT } from "../components/themePreference";
export const metadata = { title: "Kho tài liệu nội bộ" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="vi" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} /></head><body>{children}</body></html>; }
