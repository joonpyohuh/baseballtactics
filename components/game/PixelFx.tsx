"use client";
import { memo, useEffect, useRef } from "react";
import { FX, type FxId } from "@/lib/client/pixelfx";

interface Props {
  id: FxId;
  className?: string;
  style?: React.CSSProperties;
  /** reduced motion: loops render one still frame, one-shots are skipped */
  still?: boolean;
  onDone?: () => void;
}

/** Live pixelfx effect on a pixel-sized canvas, scaled by CSS. Pauses when off-screen. */
function PixelFxImpl({ id, className, style, still, onDone }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    let alive = true;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);
    (async () => {
      const [core, mod] = await Promise.all([import("@/lib/pixelfx/core/index.js"), FX[id].load()]);
      if (!alive) return;
      const { size, origin, loop } = mod.meta;
      if (still && !loop) { done.current?.(); return; }
      canvas.width = size[0];
      canvas.height = size[1];
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const frame = core.createFrame(size[0], size[1]);
      const img = new ImageData(size[0], size[1]);
      const fx = core.createFx(mod as never, { ...FX[id].options, x: origin[0], y: origin[1] });
      const render = () => {
        core.clearFrame(frame);
        fx.draw(frame);
        core.composite(frame, img.data, null);
        ctx.putImageData(img, 0, 0);
      };
      if (still) { fx.update(0.6); render(); return; }
      let last = performance.now();
      const tick = (now: number) => {
        if (!alive) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (visible || !loop) {
          fx.update(dt);
          render();
        }
        if (!loop && fx.done()) { done.current?.(); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    })();
    return () => { alive = false; cancelAnimationFrame(raf); io.disconnect(); };
  }, [id, still]);

  return <canvas ref={ref} aria-hidden className={className} style={{ imageRendering: "pixelated", ...style }} />;
}

export const PixelFx = memo(PixelFxImpl);
