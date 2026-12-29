import { useEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  /** The button's text. */
  label: ReactNode;
  title?: string;
  className?: string;
  children: ReactNode;
}

/** A button opening a panel under it, over the map; closed by a click elsewhere or Escape. */
export function Dropdown({ label, title, className, children }: Props) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !boxRef.current?.contains(event.target)) setOpen(false);
    };
    // Before anyone else hears it: Escape closes the panel alone, not the dialog around the page. On the document,
    // since a button clicked does not take the focus in every browser.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, [open]);

  return (
    <div ref={boxRef} className={["dropdown", className].filter(Boolean).join(" ")}>
      <button ref={buttonRef} type="button" aria-expanded={open} title={title} onClick={() => setOpen(!open)}>
        {label} <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open && <div className="dropdown-panel">{children}</div>}
    </div>
  );
}
