"use client";

import { useEffect, useRef, useState } from "react";

// Template is 1080 x 1350. The photo window sits inside these bounds.
const TEMPLATE_SRC = "/flyers/template.png";
const W = 1080;
const H = 1350;
const FRAME = { x: 295, y: 195, w: 482, h: 443 };

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export default function FlyerMaker() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [template, setTemplate] = useState<HTMLImageElement | null>(null);
  const [templateMissing, setTemplateMissing] = useState(false);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    loadImage(TEMPLATE_SRC).then(setTemplate, () => setTemplateMissing(true));
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    if (template) ctx.drawImage(template, 0, 0, W, H);
    if (!photo) return;

    // Cover-fit the photo into the frame, then apply zoom + pan.
    const scale =
      Math.max(FRAME.w / photo.width, FRAME.h / photo.height) * zoom;
    const dw = photo.width * scale;
    const dh = photo.height * scale;
    const dx = FRAME.x + (FRAME.w - dw) / 2 + offset.x;
    const dy = FRAME.y + (FRAME.h - dh) / 2 + offset.y;

    ctx.save();
    ctx.beginPath();
    ctx.rect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
    ctx.clip();
    ctx.drawImage(photo, dx, dy, dw, dh);
    ctx.restore();
  }, [template, photo, zoom, offset]);

  async function onFile(file?: File) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPhoto(await loadImage(url));
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  function toCanvasUnits(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX * W) / rect.width, y: (e.clientY * H) / rect.height };
  }

  function download() {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "palm-city-concert-2026.png";
      a.click();
    }, "image/png");
  }

  return (
    <div className="flex w-full flex-col items-center gap-6 lg:flex-row lg:items-start lg:justify-center lg:gap-12">
      <div className="w-full max-w-[480px]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full rounded-[5px] bg-neutral-900 shadow-2xl ${
            photo ? "cursor-grab touch-none active:cursor-grabbing" : ""
          }`}
          onPointerDown={(e) => {
            if (!photo) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = toCanvasUnits(e);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const p = toCanvasUnits(e);
            setOffset((o) => ({
              x: o.x + p.x - drag.current!.x,
              y: o.y + p.y - drag.current!.y,
            }));
            drag.current = p;
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        {templateMissing && (
          <p className="mt-3 text-sm text-red-400">
            Template not found — add it at public/flyers/template.png
          </p>
        )}
      </div>

      <div className="flex w-full max-w-[480px] flex-col gap-5 lg:max-w-sm lg:pt-8">
        <label className="flex cursor-pointer items-center justify-center rounded-[5px] bg-yellow-400 px-6 py-4 text-lg font-extrabold uppercase tracking-wide text-black transition-colors hover:bg-yellow-300">
          {photo ? "Change photo" : "Upload your photo"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>

        {photo && (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
                Zoom
              </span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.01}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="accent-yellow-400"
              />
              <span className="text-sm text-neutral-500">
                Drag the photo on the flyer to position it.
              </span>
            </div>

            <button
              onClick={download}
              className="rounded-[5px] bg-red-600 px-6 py-4 text-lg font-extrabold uppercase tracking-wide text-white transition-colors hover:bg-red-500"
            >
              Download flyer
            </button>
          </>
        )}
      </div>
    </div>
  );
}
