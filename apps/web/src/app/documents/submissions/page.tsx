"use client";
import UserLayout from "../../../components/UserLayout";
import DocumentSubmissions from "../../../components/DocumentSubmissions";
export default function SubmissionsPage() {
  return <UserLayout title="Tài liệu đã gửi" activePath="/documents/submissions"><DocumentSubmissions /></UserLayout>;
}
