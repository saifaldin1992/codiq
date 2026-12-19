/**
 * Ideas study ك-8 — the product form's chosen pictures, each with «قصّ»: a square window the
 * merchant drags the picture inside and zooms, and the square that shows replaces the file
 * before anything is uploaded. Cropping is optional; an uncropped picture goes up as it was.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Crop, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { arImageCrop as t } from "@/i18n/ar-image-crop";
import {
  centredOffset,
  clampOffset,
  cropScale,
  cropSource,
  cropToFile,
  type Offset,
  type Size,
} from "@/lib/image-crop";

const VIEW = 288;

function usePreview(file: File) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return url;
}

/** Where the picture sits in the window, and how the merchant moves and zooms it. */
function useCrop() {
  const drag = useRef<{ x: number; y: number; from: Offset } | null>(null);
  const [natural, setNatural] = useState<Size | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const scale = natural ? cropScale(natural, VIEW, zoom) : 1;
  const loaded = (size: Size) => {
    setNatural(size);
    setOffset(centredOffset(size, VIEW, 1));
  };
  const zoomTo = (next: number) => {
    if (!natural) return;
    // Zoom about the window's centre, so the part in view stays in view.
    const centre = { x: (VIEW / 2 - offset.x) / scale, y: (VIEW / 2 - offset.y) / scale };
    const nextScale = cropScale(natural, VIEW, next);
    const moved = { x: VIEW / 2 - centre.x * nextScale, y: VIEW / 2 - centre.y * nextScale };
    setZoom(next);
    setOffset(clampOffset(natural, VIEW, next, moved));
  };
  const pointer = {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, y: event.clientY, from: offset };
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (!drag.current || !natural) return;
      const { x, y, from } = drag.current;
      const next = { x: from.x + event.clientX - x, y: from.y + event.clientY - y };
      setOffset(clampOffset(natural, VIEW, zoom, next));
    },
    onPointerUp: () => (drag.current = null),
  };
  return { natural, zoom, offset, scale, loaded, zoomTo, pointer };
}

function CropWindow({ file, onDone }: { file: File; onDone: (file: File | null) => void }) {
  const url = usePreview(file);
  const image = useRef<HTMLImageElement>(null);
  const { natural, zoom, offset, scale, loaded, zoomTo, pointer } = useCrop();
  const apply = async () => {
    if (!natural || !image.current) return onDone(null);
    onDone(await cropToFile(file, image.current, cropSource(natural, VIEW, zoom, offset)));
  };
  const placed = natural && {
    width: natural.w * scale,
    height: natural.h * scale,
    transform: `translate(${offset.x}px, ${offset.y}px)`,
  };
  return (
    <div className="space-y-4">
      <div
        data-testid="crop-window"
        className="relative mx-auto cursor-grab touch-none overflow-hidden rounded-2xl bg-codiq-surface-sunken"
        style={{ width: VIEW, height: VIEW }}
        {...pointer}
      >
        <img
          loading="eager"
          ref={image}
          src={url}
          alt=""
          draggable={false}
          onLoad={({ currentTarget: img }) => loaded({ w: img.naturalWidth, h: img.naturalHeight })}
          className="absolute left-0 top-0 max-w-none select-none"
          style={placed || { visibility: "hidden" }}
        />
      </div>
      <label className="block text-xs font-bold text-codiq-text-secondary">
        {t.zoom}
        <input
          type="range"
          data-testid="crop-zoom"
          min={1}
          max={3}
          step={0.05}
          value={zoom}
          onChange={(event) => zoomTo(Number(event.target.value))}
          className="mt-2 block w-full accent-codiq-accent"
        />
      </label>
      <div className="flex gap-2">
        <Button type="button" data-testid="crop-apply" disabled={!natural} onClick={apply}>
          {t.apply}
        </Button>
        <Button type="button" variant="outline" onClick={() => onDone(null)}>
          {t.cancel}
        </Button>
      </div>
    </div>
  );
}

function Thumb({ file, cropped, onCrop, onRemove }: ThumbProps) {
  const url = usePreview(file);
  return (
    <li className="w-20 space-y-1 text-center" data-testid="chosen-image">
      <img loading="eager" src={url} alt="" className="h-20 w-20 rounded-xl object-cover" />
      <div className="flex justify-center gap-1">
        <button
          type="button"
          data-testid="chosen-image-crop"
          onClick={onCrop}
          className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-bold text-codiq-accent hover:bg-codiq-accent-soft"
        >
          <Crop className="h-3 w-3" />
          {cropped ? t.cropped : t.crop}
        </button>
        <button
          type="button"
          aria-label={t.remove}
          onClick={onRemove}
          className="rounded-lg p-0.5 text-codiq-text-muted hover:text-codiq-danger"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </li>
  );
}
type ThumbProps = { file: File; cropped: boolean; onCrop: () => void; onRemove: () => void };

type ChosenProps = { files: File[]; onChange: (files: File[]) => void };

/** The chosen pictures, each croppable; `onChange` receives the list as it will be uploaded. */
export function ChosenImages({ files, onChange }: ChosenProps) {
  const [editing, setEditing] = useState<number | null>(null);
  const [cropped, setCropped] = useState<Set<File>>(new Set());
  if (!files.length) return null;
  const done = (index: number, next: File | null) => {
    setEditing(null);
    if (!next) return;
    onChange(files.map((file, at) => (at === index ? next : file)));
    setCropped((before) => new Set(before).add(next));
  };
  return (
    <>
      <ul className="mt-3 flex flex-wrap gap-3">
        {files.map((file, index) => (
          <Thumb
            key={`${file.name}-${index}`}
            file={file}
            cropped={cropped.has(file)}
            onCrop={() => setEditing(index)}
            onRemove={() => onChange(files.filter((_, at) => at !== index))}
          />
        ))}
      </ul>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.title}</DialogTitle>
            <DialogDescription>{t.hint}</DialogDescription>
          </DialogHeader>
          {editing !== null && files[editing] ? (
            <CropWindow file={files[editing]} onDone={(next) => done(editing, next)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
