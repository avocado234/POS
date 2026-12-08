import type { SVGProps } from "react";

/**
 * Geometric double-line "TP" monogram for "the prow".
 * Uses currentColor so it adapts to both light (#111111) and dark (#FAF7F2) surfaces.
 */
export function BrandMark({
  className = "h-6 w-6",
  ...props
}: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {/* Outer T top bar flowing into outer P bowl */}
      <path
        d="M16 18H55C72 18 82 28 82 41C82 54 72 64 55 64H45"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      {/* Inner T top bar turning down into left stem */}
      <path
        d="M16 30H33V84"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      {/* Right stem (shared by T/P) */}
      <path
        d="M45 18V84"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="square"
      />
      {/* Inner P loop */}
      <path
        d="M45 30H55C64 30 70 34.5 70 41C70 47.5 64 52 55 52H45"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
    </svg>
  );
}
