"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Template is 1080 x 1350. The photo window sits inside these bounds.
const TEMPLATE_SRC = "/flyers/template.png";
const W = 1080;
const H = 1350;
const FRAME = { x: 295, y: 195, w: 482, h: 443 };
// Phone photos can be 50MP+. Shrink them so mobile browsers don't choke.
const MAX_PHOTO_SIDE = 1600;
const MAX_ZOOM = 4;

type Photo = HTMLCanvasElement;
type View = { zoom: number; x: number; y: number };

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read that image"));
    img.src = src;
  });
}

async function prepPhoto(file: File): Promise<Photo> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Keep the photo covering the whole frame — no empty gaps at the edges.
function clampView(photo: Photo, v: View): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom));
  const base = Math.max(FRAME.w / photo.width, FRAME.h / photo.height);
  const dw = photo.width * base * zoom;
  const dh = photo.height * base * zoom;
  const maxX = (dw - FRAME.w) / 2;
  const maxY = (dh - FRAME.h) / 2;
  return {
    zoom,
    x: Math.min(maxX, Math.max(-maxX, v.x)),
    y: Math.min(maxY, Math.max(-maxY, v.y)),
  };
}

const FILE_NAME = "palm-city-concert-2026.jpg";
const SAVED_NOTICE =
  "Flyer saved to your device. Open WhatsApp → Status → pick it from your gallery.";

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12m0 0-5-5m5 5 5-5M5 21h14" />
    </svg>
  );
}

export default function FlyerMaker() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [template, setTemplate] = useState<HTMLImageElement | null>(null);
  const [templateMissing, setTemplateMissing] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<File | null>(null);

  // Active pointers (1 = drag, 2 = pinch). Values are read synchronously.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number } | null>(null);

  useEffect(() => {
    loadImage(TEMPLATE_SRC).then(setTemplate, () => setTemplateMissing(true));
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const id = requestAnimationFrame(() => {
      ctx.clearRect(0, 0, W, H);
      if (template) ctx.drawImage(template, 0, 0, W, H);
      if (!photo) return;

      const base = Math.max(FRAME.w / photo.width, FRAME.h / photo.height);
      const dw = photo.width * base * view.zoom;
      const dh = photo.height * base * view.zoom;
      const dx = FRAME.x + (FRAME.w - dw) / 2 + view.x;
      const dy = FRAME.y + (FRAME.h - dh) / 2 + view.y;

      ctx.save();
      ctx.beginPath();
      ctx.rect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
      ctx.clip();
      ctx.drawImage(photo, dx, dy, dw, dh);
      ctx.restore();
    });
    return () => cancelAnimationFrame(id);
  }, [template, photo, view]);

  // Keep a ready-to-share file of the current flyer (built once edits pause).
  useEffect(() => {
    fileRef.current = null;
    if (!photo || !template) return;
    let cancelled = false;
    const t = setTimeout(() => {
      canvasRef.current?.toBlob(
        (blob) => {
          if (blob && !cancelled)
            fileRef.current = new File([blob], FILE_NAME, {
              type: "image/jpeg",
            });
        },
        "image/jpeg",
        0.92,
      );
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [template, photo, view]);

  const update = useCallback(
    (fn: (v: View) => View) => {
      if (!photo) return;
      setView((v) => clampView(photo, fn(v)));
    },
    [photo],
  );

  async function onFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // allow picking the same file again
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const p = await prepPhoto(file);
      setPhoto(p);
      setView({ zoom: 1, x: 0, y: 0 });
    } catch {
      setError(
        "Couldn't open that photo. Try a JPG or PNG (or take a screenshot of it).",
      );
    } finally {
      setBusy(false);
    }
  }

  // Convert screen pixels to canvas pixels.
  function ratio() {
    const rect = canvasRef.current!.getBoundingClientRect();
    return W / rect.width;
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!photo) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // some browsers refuse capture; dragging still works without it
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, next);
    const r = ratio();

    if (pointers.current.size === 1) {
      const dx = (next.x - prev.x) * r;
      const dy = (next.y - prev.y) * r;
      update((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const factor = dist / gesture.current.dist;
      gesture.current = { dist };
      update((v) => ({ ...v, zoom: v.zoom * factor }));
    }
  }

  function onPointerEnd(e: React.PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current = null;
  }

  function onWheel(e: React.WheelEvent<HTMLCanvasElement>) {
    if (!photo) return;
    const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;
    update((v) => ({ ...v, zoom: v.zoom * factor }));
  }

  function getBlob() {
    return new Promise<Blob | null>((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) return resolve(null);
      canvas.toBlob(resolve, "image/jpeg", 0.92);
    });
  }

  async function download() {
    const blob = await getBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = FILE_NAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function share() {
    setNotice(null);
    // Use the pre-built file so the share sheet opens straight from the tap
    // (iPhone blocks it if we wait to generate the image first).
    let file = fileRef.current;
    if (!file) {
      const blob = await getBlob();
      if (!blob) return;
      file = new File([blob], FILE_NAME, { type: "image/jpeg" });
    }

    if (navigator.canShare?.({ files: [file] })) {
      try {
        // Image only, so WhatsApp posts the flyer itself (great for Status).
        await navigator.share({ files: [file] });
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          await download();
          setNotice(SAVED_NOTICE);
        }
      }
      return;
    }

    // Browser can't share images (e.g. desktop or some in-app browsers).
    await download();
    setNotice(SAVED_NOTICE);
  }

  const btn =
    "flex h-11 items-center justify-center gap-2 rounded-[5px] text-sm font-bold uppercase tracking-wider transition-colors";
  const zoomBtn =
    "flex size-8 shrink-0 items-center justify-center rounded-[5px] border border-white/15 text-lg leading-none text-white transition-colors hover:bg-white/10 disabled:opacity-30";

  return (
    <div className="flex w-full flex-col items-center gap-6 lg:flex-row lg:items-start lg:justify-center lg:gap-12">
      <div className="w-full max-w-[480px]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`block w-full select-none rounded-[5px] bg-neutral-900 shadow-2xl ${
            photo ? "cursor-grab touch-none active:cursor-grabbing" : ""
          }`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onWheel={onWheel}
        />
        {templateMissing && (
          <p className="mt-3 text-sm text-red-400">
            Template not found — add it at public/flyers/template.png
          </p>
        )}
      </div>

      <div className="flex w-full max-w-[480px] flex-col gap-4 lg:max-w-sm lg:pt-8">
        {!photo && (
          <label
            className={`flex h-12 cursor-pointer items-center justify-center rounded-[5px] bg-yellow-400 text-sm font-extrabold uppercase tracking-wider text-black transition-colors hover:bg-yellow-300 ${
              busy ? "pointer-events-none opacity-60" : ""
            }`}
          >
            {busy ? "Loading photo…" : "Upload your photo"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onFile(e.currentTarget)}
            />
          </label>
        )}

        {error && <p className="text-sm text-red-400">{error}</p>}

        {photo && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={share}
                className={`${btn} bg-green-600 text-white hover:bg-green-500`}
              >
                <ShareIcon />
                Share
              </button>
              <button
                type="button"
                onClick={download}
                className={`${btn} border border-white/20 text-white hover:bg-white/10`}
              >
                <DownloadIcon />
                Download
              </button>
            </div>
            {notice && <p className="text-sm text-green-400">{notice}</p>}

            <div className="flex flex-col gap-2 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-neutral-500">
                <span>Drag to move · pinch to zoom</span>
                <button
                  type="button"
                  onClick={() => setView({ zoom: 1, x: 0, y: 0 })}
                  className="uppercase hover:text-white"
                >
                  Reset
                </button>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => update((v) => ({ ...v, zoom: v.zoom / 1.15 }))}
                  disabled={view.zoom <= 1}
                  className={zoomBtn}
                >
                  −
                </button>
                <input
                  type="range"
                  aria-label="Zoom"
                  min={1}
                  max={MAX_ZOOM}
                  step={0.01}
                  value={view.zoom}
                  onChange={(e) => {
                    const zoom = Number(e.target.value);
                    update((v) => ({ ...v, zoom }));
                  }}
                  className="h-2 flex-1 accent-yellow-400"
                />
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => update((v) => ({ ...v, zoom: v.zoom * 1.15 }))}
                  disabled={view.zoom >= MAX_ZOOM}
                  className={zoomBtn}
                >
                  +
                </button>
              </div>
            </div>

            <label
              className={`cursor-pointer self-center text-xs font-semibold uppercase tracking-wider text-yellow-400 hover:text-yellow-300 ${
                busy ? "pointer-events-none opacity-60" : ""
              }`}
            >
              {busy ? "Loading photo…" : "Change photo"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => onFile(e.currentTarget)}
              />
            </label>
          </>
        )}
      </div>
    </div>
  );
}
