import type { InputHTMLAttributes } from "react";

/** A labelled input. The label is always visible — placeholders vanish as you type. */
export default function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="text-[13.5px] font-semibold text-ink">{label}</span>
      {hint && <span className="block text-[12.5px] text-ink-2 mt-0.5">{hint}</span>}
      <input
        {...input}
        className="mt-1.5 w-full h-[50px] px-3.5 rounded-xl bg-sunk border border-line text-[16px]
                   focus:border-line-2 focus:bg-surface outline-none transition-colors"
      />
    </label>
  );
}
