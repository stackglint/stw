import { STACK_ICONS } from "@/lib/stackIcons";

/* Flat brand logo tile for the Elements section. */
export function StackLogo({ name, className = "" }: { name: string; className?: string }) {
  const icon = STACK_ICONS[name];
  if (!icon) return null;
  return (
    <span className={`stack-logo ${className}`} style={{ "--ib": icon.bg, "--if": icon.fg } as React.CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 24 24"
        {...(icon.stroke
          ? { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const }
          : { fill: "currentColor" })}>
        <path d={icon.d} />
      </svg>
    </span>
  );
}
