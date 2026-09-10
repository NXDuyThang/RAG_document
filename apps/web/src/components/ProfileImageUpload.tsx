"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { profileImageFileError } from "./profileImageFile";

interface ProfileImageUploadProps {
  label: string;
  currentUrl?: string | null;
  value?: File | null;
  maxBytes: number;
  onChange: (file: File | null) => void;
}

export default function ProfileImageUpload({ label, currentUrl, value, maxBytes, onChange }: ProfileImageUploadProps) {
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [selectedPreview, setSelectedPreview] = useState("");
  const objectUrlRef = useRef<string>();
  const preview = selectedPreview || currentUrl;

  useEffect(() => () => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); }, []);
  useEffect(() => {
    if (value) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = undefined;
    setSelectedPreview(""); setFileName("");
  }, [value]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const validationError = profileImageFileError(file, maxBytes);
    if (validationError) { setError(validationError); return; }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = objectUrl;
      setSelectedPreview(objectUrl); setFileName(file.name); setError(""); onChange(file);
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); setError("Tệp đã chọn không phải là ảnh hợp lệ."); };
    image.src = objectUrl;
  }

  return <div className="profile-image-field profile-image-upload">
    <span className="profile-image-label">{label}</span>
    <div className="profile-image-preview">
      {preview
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={preview} alt={label} referrerPolicy="no-referrer" />
        : <span>Chưa có ảnh</span>}
    </div>
    <div className="profile-upload-actions">
      <label className="secondary-button profile-image-select">{value ? "Chọn ảnh khác" : "Chọn ảnh"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseFile} /></label>
      {value && <button type="button" className="link-button" onClick={() => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); objectUrlRef.current = undefined; setSelectedPreview(""); onChange(null); setFileName(""); }}>Bỏ ảnh đã chọn</button>}
    </div>
    {fileName && value && <small className="profile-upload-file" title={fileName}>{fileName}</small>}
    {error && <small className="error" role="alert">{error}</small>}
  </div>;
}
