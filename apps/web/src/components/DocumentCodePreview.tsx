"use client";

import { useEffect, useState } from "react";
import { documentCodePrefix } from "@document-rag/contracts";

export default function DocumentCodePreview({ departmentCode, existingCode }: { departmentCode?: string; existingCode?: string | null }) {
  const [date, setDate] = useState<Date>();
  useEffect(() => {
    if (!departmentCode || existingCode !== undefined) return;
    const update = () => setDate(new Date());
    update();
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [departmentCode, existingCode]);
  return <label>Mã tài liệu
    <input readOnly value={existingCode !== undefined ? existingCode ?? "Chưa có mã" : departmentCode && date ? documentCodePrefix(departmentCode, date) + "-XXX" : ""} placeholder="Chọn phòng ban để xem mã dự kiến" />
    {existingCode === undefined && <small>Hệ thống cấp mã chính thức khi lưu.</small>}
  </label>;
}
