/** Product mark: a contract sheet with a tick. Neutral colours on purpose. */
export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="4" y="3" width="20" height="26" rx="3" stroke="#c9a227" strokeWidth="2" />
      <path d="M9 11h10M9 16h10M9 21h5" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
      <circle cx="23" cy="23" r="7" fill="#0f172a" />
      <path d="M19.8 23.2l2.2 2.2 4.2-4.6" stroke="#c9a227" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
