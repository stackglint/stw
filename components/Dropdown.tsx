"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";

/* Accessible animated select: button + listbox, full keyboard support, hidden input for forms. */
export function Dropdown({ id, labelId, name, value, options, onChange }: {
  id: string; labelId: string; name: string; value: string; options: string[]; onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, options.indexOf(value)));
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => { if (open) list.current?.focus({ preventScroll: true }); }, [open]);

  const show = () => { setActive(Math.max(0, options.indexOf(value))); setOpen(true); };
  const pick = (i: number) => { onChange(options[i]); setOpen(false); button.current?.focus(); };

  const onButtonKey = (e: React.KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); }
  };
  const onListKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    const move: Record<string, number> = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last };
    if (e.key in move) { e.preventDefault(); setActive(move[e.key]); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); button.current?.focus(); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1) {
      const now = Date.now(), t = typed.current;
      t.text = (now - t.at > 600 ? "" : t.text) + e.key.toLowerCase(); t.at = now;
      const hit = options.findIndex(o => o.toLowerCase().startsWith(t.text));
      if (hit >= 0) setActive(hit);
    }
  };

  return (
    <div ref={root} className="relative min-w-0">
      <input type="hidden" name={name} value={value} />
      <button ref={button} id={id} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-labelledby={`${labelId} ${id}`}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onButtonKey}
        className={`flex w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-xl border bg-bg px-3.5 py-[13px] text-left font-medium text-fg outline-none transition ${open ? "border-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-accent)_18%,transparent)]" : "border-line hover:border-accent/60 focus-visible:border-accent"}`}>
        <span className="min-w-0 truncate">{value}</span>
        <motion.svg viewBox="0 0 24 24" aria-hidden="true" animate={{ rotate: open ? 180 : 0 }} transition={{ type: "spring", stiffness: 400, damping: 26 }}
          className={`size-[18px] shrink-0 fill-none [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2.4] ${open ? "stroke-accent" : "stroke-muted"}`}>
          <path d="M6 9l6 6 6-6" />
        </motion.svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul ref={list} id={listId} role="listbox" tabIndex={-1} aria-labelledby={labelId} aria-activedescendant={`${listId}-${active}`}
            onKeyDown={onListKey}
            initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            className="absolute inset-x-0 top-[calc(100%+8px)] z-30 grid origin-top gap-0.5 overflow-hidden rounded-xl border border-line bg-surface-2/95 p-1.5 shadow-[0_24px_60px_-16px_rgb(0_0_0/0.85)] outline-none backdrop-blur-md">
            {options.map((o, i) => {
              const selected = o === value;
              return (
                <motion.li key={o} id={`${listId}-${i}`} role="option" aria-selected={selected}
                  initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.02 + i * 0.025, duration: 0.18 }}
                  onPointerEnter={() => setActive(i)} onClick={() => pick(i)}
                  className={`relative flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-[0.95rem] ${selected ? "text-accent" : "text-fg"}`}>
                  {i === active && <motion.span layoutId={`${listId}-hl`} className="absolute inset-0 rounded-lg bg-accent/10" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                  <span className="relative">{o}</span>
                  {selected && (
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="relative size-4 fill-none stroke-accent [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:3]"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  )}
                </motion.li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
