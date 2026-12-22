import "./styles.css";
import "./workspace.css";
import "./workspace-theme.css";
import "./color-theme.css";
import "./notifications.css";
import "./document-actions.css";
import "./document-controls.css";
import "./audit-logs.css";
import "./admin-workspace.css";
import "./feature-pages.css";
import "./mobile-workspace.css";
import "./review.css";
import "./hub.css";
import { THEME_BOOTSTRAP_SCRIPT } from "../components/themePreference";
import WorkspaceEntry from "../components/WorkspaceEntry";
export const metadata = { title: "Kho tài liệu nội bộ" };
export const viewport = { viewportFit: "cover" } as const;
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} /></head>
      <body><WorkspaceEntry>{children}</WorkspaceEntry></body>
    </html>
  );
}
