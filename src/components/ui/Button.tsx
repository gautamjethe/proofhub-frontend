import clsx from "clsx";
import { LoaderCircle } from "lucide-react";
import { forwardRef } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-white hover:bg-primary-hover shadow-sm",
  secondary: "bg-surface-3 text-text hover:bg-border",
  outline: "border border-border bg-surface text-text hover:bg-surface-2",
  ghost: "text-muted hover:bg-surface-3 hover:text-text",
  danger: "bg-danger text-white hover:opacity-90",
};

export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md"; loading?: boolean }>(
  function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref) {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={clsx(
          "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition disabled:cursor-not-allowed disabled:opacity-60",
          size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
          VARIANTS[variant],
          className,
        )}
        {...rest}
      >
        {loading && <LoaderCircle className="size-3.5 animate-spin" />}
        {children}
      </button>
    );
  },
);

export function IconButton({ label, className, children, active, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx("inline-flex size-7 items-center justify-center rounded-md text-muted transition hover:bg-surface-3 hover:text-text", active && "bg-primary-soft text-primary", className)}
      {...rest}
    >
      {children}
    </button>
  );
}
