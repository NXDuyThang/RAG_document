"use client";
import AdminLayout from "../../../../components/AdminLayout";
import DocumentSubmissions from "../../../../components/DocumentSubmissions";
export default function ReviewSubmissionsPage() {
  return <AdminLayout title="Duyệt tài liệu" activePath="/admin/documents/submissions" hideTitle><DocumentSubmissions admin /></AdminLayout>;
}
