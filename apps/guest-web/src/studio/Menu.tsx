import { useEffect, useRef, useState, type ReactNode } from "react";

/** A button that opens a small list. Closes on Escape, a tap elsewhere, or once something in it is chosen. */
export function Menu(props: { label: string; className: string; face: ReactNode; up?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={ref} className="s-menu">
      <button ref={button} type="button" className={props.className} aria-label={props.label} title={props.label} aria-expanded={open} onClick={() => setOpen(!open)}>
        {props.face}
      </button>
      {open && (
        <div
          className={props.up ? "s-drop up" : "s-drop"}
          role="group"
          aria-label={props.label}
          onClick={(e) => (e.target as HTMLElement).closest("[data-item]") && setOpen(false)}
        >
          {props.children}
        </div>
      )}
    </div>
  );
}

export const Item = (props: { onClick: () => void; bad?: boolean; children: ReactNode }) => (
  <button type="button" data-item className={props.bad ? "bad" : undefined} onClick={props.onClick}>
    {props.children}
  </button>
);
