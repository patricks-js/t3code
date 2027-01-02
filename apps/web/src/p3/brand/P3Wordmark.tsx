import type { SVGProps } from "react";

/** Takes the place of T3Wordmark everywhere, through the overrides in p3/vite-plugin.ts. */
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      {...(props["aria-label"] === undefined ? {} : { "aria-label": "P3" })}
      viewBox="0 0 98 58"
      fill="none"
      stroke="currentColor"
      strokeWidth="11"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M5.5 58V5.5H24a15 15 0 0 1 0 30H5.5" />
      <path d="M53 5.5H87L70 24.5a14 14 0 1 1-15.5 21" />
    </svg>
  );
}
