export default function BrandMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="نشان مالیمو">
      <rect width="48" height="48" rx="13" fill="#1E63E9" />
      <rect x="10" y="13" width="28" height="2.8" rx="1.4" fill="#FFFFFF" />
      <rect x="10" y="21.8" width="21" height="2.8" rx="1.4" fill="#FFFFFF" opacity="0.85" />
      <rect x="10" y="30.6" width="13" height="2.8" rx="1.4" fill="#FFFFFF" opacity="0.7" />
      <path
        d="M27 35 L33 27.5 L38 31"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
