"use client";

import AnimatedIcon from "./AnimatedIcon";

import { ChangeEvent, PointerEvent, useEffect, useRef, useState } from "react";
import { clampImageOffset, coverScale, imageOutputSize, normalizeQuarterTurn, type ImageOffset } from "./profileImageGeometry";

const previewWidth = 420;
const supportedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

interface ProfileImageEditorProps {
  label: string;
  hideLabel?: boolean;
  aspectRatio: number;
  outputWidth: number;
  shape?: "circle" | "rectangle";
  currentUrl?: string | null;
  value?: string;
  onChange: (dataUrl: string) => void;
}

export default function ProfileImageEditor({ label, hideLabel = false, aspectRatio, outputWidth, shape = "rectangle", currentUrl, value, onChange }: ProfileImageEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const objectUrlRef = useRef<string>();
  const dragRef = useRef<{ pointerId: number; x: number; y: number; origin: ImageOffset }>();
  const [source, setSource] = useState("");
  const [open, setOpen] = useState(false);
  const [imageRevision, setImageRevision] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [offset, setOffset] = useState<ImageOffset>({ x: 0, y: 0 });
  const [error, setError] = useState("");
  const viewport = imageOutputSize(previewWidth, aspectRatio);

  useEffect(() => () => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); }, []);

  useEffect(() => {
    if (!source) { imageRef.current = null; return; }
    const image = new Image();
    image.onload = () => { imageRef.current = image; setOffset({ x: 0, y: 0 }); setImageRevision((current) => current + 1); };
    image.onerror = () => setError("Không thể đọc ảnh đã chọn.");
    image.src = source;
    return () => { image.onload = null; image.onerror = null; };
    // draw is intentionally triggered after the image has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  useEffect(() => { if (open) draw(); }, [open, imageRevision, zoom, rotation, flipped, offset]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  function draw(target = canvasRef.current, targetWidth = viewport.width, targetHeight = viewport.height) {
    const image = imageRef.current;
    const context = target?.getContext("2d");
    if (!target || !context || !image) return;
    const ratio = targetWidth / viewport.width;
    target.width = targetWidth;
    target.height = targetHeight;
    const safeOffset = clampImageOffset(offset, image.naturalWidth, image.naturalHeight, viewport.width, viewport.height, rotation, zoom);
    const scale = coverScale(image.naturalWidth, image.naturalHeight, viewport.width, viewport.height, rotation) * zoom * ratio;
    context.clearRect(0, 0, targetWidth, targetHeight);
    context.fillStyle = "#020617";
    context.fillRect(0, 0, targetWidth, targetHeight);
    context.save();
    context.translate(targetWidth / 2 + safeOffset.x * ratio, targetHeight / 2 + safeOffset.y * ratio);
    context.rotate(normalizeQuarterTurn(rotation) * Math.PI / 180);
    context.scale(flipped ? -scale : scale, scale);
    context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
    context.restore();
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!supportedImageTypes.has(file.type)) { setError("Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP."); return; }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const nextSource = URL.createObjectURL(file);
    objectUrlRef.current = nextSource;
    setSource(nextSource); setZoom(1); setRotation(0); setFlipped(false); setOffset({ x: 0, y: 0 }); setError(""); setOpen(true);
  }

  function rotate(delta: number) {
    setRotation((current) => normalizeQuarterTurn(current + delta));
    setOffset({ x: 0, y: 0 });
  }

  function reset() { setZoom(1); setRotation(0); setFlipped(false); setOffset({ x: 0, y: 0 }); }

  function save() {
    if (!imageRef.current) return;
    const output = imageOutputSize(outputWidth, aspectRatio);
    const canvas = document.createElement("canvas");
    draw(canvas, output.width, output.height);
    onChange(canvas.toDataURL("image/jpeg", 0.9));
    setOpen(false);
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, origin: offset };
  }

  function moveDrag(event: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    const image = imageRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !image) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const candidate = { x: drag.origin.x + (event.clientX - drag.x) * viewport.width / rect.width, y: drag.origin.y + (event.clientY - drag.y) * viewport.height / rect.height };
    setOffset(clampImageOffset(candidate, image.naturalWidth, image.naturalHeight, viewport.width, viewport.height, rotation, zoom));
  }

  function endDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = undefined;
  }

  const preview = value || currentUrl;
  return <div className={`profile-image-field ${shape}`}>
    {!hideLabel && <span className="profile-image-label">{label}</span>}
    <div className="profile-image-preview">
      {preview
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={preview} alt={label} referrerPolicy="no-referrer" />
        : <span>Chưa có ảnh</span>}
    </div>
    <label className="secondary-button profile-image-select">Chọn và chỉnh ảnh<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseFile} /></label>
    {value && <button type="button" className="link-button" onClick={() => setOpen(true)}>Chỉnh lại</button>}
    {error && <small className="error" role="alert">{error}</small>}

    {open && <div className="profile-image-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="profile-image-editor-dialog" role="dialog" aria-modal="true" aria-label={`Chỉnh ${label}`}>
        <div className="profile-image-editor-heading"><button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Đóng trình chỉnh ảnh"><AnimatedIcon name="close" size={20} /></button></div>
        <div className={`profile-image-crop ${shape}`} style={{ aspectRatio: String(aspectRatio) }}>
          <canvas ref={canvasRef} width={viewport.width} height={viewport.height} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} aria-label="Kéo để căn ảnh" />
          {shape === "circle" && <div className="profile-image-circle-mask" aria-hidden="true" />}
          <div className="profile-image-grid" aria-hidden="true" />
        </div>
        <label className="profile-image-zoom"><span>Thu nhỏ</span><input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(event) => { setZoom(Number(event.target.value)); setOffset((current) => imageRef.current ? clampImageOffset(current, imageRef.current.naturalWidth, imageRef.current.naturalHeight, viewport.width, viewport.height, rotation, Number(event.target.value)) : current); }} aria-label="Mức thu phóng" /><span>Phóng to</span></label>
        <div className="profile-image-tools" aria-label="Công cụ chỉnh ảnh">
          <button type="button" onClick={() => rotate(-90)}><AnimatedIcon name="reload" direction="left" size={20} /> Xoay trái</button>
          <button type="button" onClick={() => rotate(90)}><AnimatedIcon name="reload" size={20} /> Xoay phải</button>
          <button type="button" onClick={() => setFlipped((current) => !current)}><AnimatedIcon name="arrow" direction="left" size={20} /> Lật ngang</button>
          <button type="button" onClick={reset}>Đặt lại</button>
        </div>
        <div className="profile-image-editor-actions"><button type="button" className="secondary-button" onClick={() => setOpen(false)}>Hủy</button><button type="button" onClick={save}>Dùng ảnh này</button></div>
      </section>
    </div>}
  </div>;
}
