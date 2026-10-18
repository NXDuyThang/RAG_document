"use client";

import WorkspaceLayout, { type WorkspaceLayoutProps } from "./WorkspaceLayout";

export default function AdminLayout(props: WorkspaceLayoutProps) {
  return <WorkspaceLayout {...props} admin />;
}
