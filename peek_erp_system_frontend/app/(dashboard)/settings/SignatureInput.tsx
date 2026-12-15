"use client";

import { useRef, useState } from "react";
import { Eraser, PenLine, Upload } from "lucide-react";
import { toast } from "sonner";

const WIDTH = 480;
const HEIGHT = 160;

/** Draw or upload a signature. The value is a small PNG as a data URL, empty for none. */
export function SignatureInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);
  const drawing = useRef(false);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) * WIDTH) / box.width, ((e.clientY - box.top) * HEIGHT) / box.height] as const;
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = e.currentTarget.getContext("2d")!;
    drawing.current = true;
    Object.assign(ctx, { lineWidth: 3, lineCap: "round", lineJoin: "round", strokeStyle: "#14213d" });
    ctx.beginPath();
    ctx.moveTo(...point(e));
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.lineTo(...point(e));
    ctx.stroke();
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(canvasRef.current!.toDataURL("image/png"));
  };

  async function upload(file?: File) {
    if (!file) return;
    try {
      const image = await createImageBitmap(file);
      const scale = Math.min(WIDTH / image.width, HEIGHT / image.height, 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = canvas.toDataURL("image/png");
      // Photos are much larger as PNG than a signature on white paper
      onChange(png.length <= 60000 ? png : canvas.toDataURL("image/jpeg", 0.7));
      setOpen(false);
    } catch {
      toast.error("This file is not a picture");
    }
  }

  const button =
    "inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-muted cursor-pointer";

  return (
    <div className="flex-1 space-y-2">
      {open ? (
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          aria-label="Draw the signature here"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          className="w-full touch-none cursor-crosshair rounded-lg border border-dashed border-border bg-white"
          style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
        />
      ) : value ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL, nothing to optimise
        <img src={value} alt="Saved signature" className="h-16 rounded-lg border border-border bg-white object-contain px-2" />
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {!open && (
          <button type="button" className={button} onClick={() => setOpen(true)}>
            <PenLine className="h-3 w-3" /> Draw
          </button>
        )}
        <label className={button}>
          <Upload className="h-3 w-3" /> Upload
          <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {(value || open) && (
          <button type="button" className={button} onClick={() => { onChange(""); setOpen(false); }}>
            <Eraser className="h-3 w-3" /> Remove
          </button>
        )}
      </div>
    </div>
  );
}
