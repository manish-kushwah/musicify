"use client";

export function MusicifyLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Rounded Square Colorful Piano Base */}
      <rect x="2" y="2" width="36" height="36" rx="10" fill="#FFF7EB" />
      {/* Colorful Piano Keys */}
      <rect x="5" y="6" width="5.5" height="28" rx="2.5" fill="#7752BE" />
      <rect x="11.2" y="6" width="5.5" height="28" rx="2.5" fill="#FF9900" />
      <rect x="17.4" y="6" width="5.5" height="28" rx="2.5" fill="#F03E3D" />
      <rect x="23.6" y="6" width="5.5" height="28" rx="2.5" fill="#4DADF7" />
      <rect x="29.8" y="6" width="5.2" height="28" rx="2.5" fill="#20C997" />

      {/* Crisp Sharp/Flat Piano Keys */}
      <rect x="9.3" y="6" width="3.4" height="16" rx="1.6" fill="#2F281E" />
      <rect x="15.5" y="6" width="3.4" height="16" rx="1.6" fill="#2F281E" />
      <rect x="27.8" y="6" width="3.4" height="16" rx="1.6" fill="#2F281E" />
    </svg>
  );
}
