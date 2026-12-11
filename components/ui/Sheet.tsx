"use client";
import { useEffect } from "react";
import { X } from "lucide-react";

export function Sheet({ title, kicker, onClose, children, footer, tall }: {
  title: string; kicker?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; tall?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="닫기" className="anim-fade absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`anim-sheet relative flex flex-col rounded-t-[18px] bg-panel shadow-[0_-20px_60px_rgba(0,0,0,0.6)] ${tall ? "max-h-[92%]" : "max-h-[84%]"}`}
        style={{ paddingBottom: "var(--safe-bottom)" }}>
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-white/15" />
        <div className="flex items-end justify-between px-5 pb-3 pt-3">
          <div>
            {kicker && <div className={`${/[가-힣]/.test(kicker) ? "label-ko" : "label"} mb-1.5 text-muted`}>{kicker}</div>}
            <h2 className="text-[19px] font-bold leading-tight tracking-[-0.025em]">{title}</h2>
          </div>
          <button onClick={onClose} aria-label="닫기" className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-muted active:bg-white/5">
            <X size={20} />
          </button>
        </div>
        <div className="scroll-y min-h-0 flex-1 px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-line px-5 pb-3 pt-3">{footer}</div>}
      </div>
    </div>
  );
}
