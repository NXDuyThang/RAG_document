import AdminLayout from "../../../components/AdminLayout";
import AuditLogList from "../../../components/AuditLogList";

export default function AuditLogsPage() {
  return <AdminLayout title="Nhật ký hoạt động" activePath="/admin/audit-logs"><AuditLogList /></AdminLayout>;
}
