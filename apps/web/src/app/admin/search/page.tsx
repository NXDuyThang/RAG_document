import { redirect } from "next/navigation";

export default function LegacyAdminSearchRedirect() {
  redirect("/admin/documents");
}
