// Neutral "P" lettermark for PromoHorse. Kept in step with app/icon.svg.
export default function BrandMark({ size = 32, className = '' }) {
    return (
        <svg
            className={className}
            width={size}
            height={size}
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
        >
            <rect width="32" height="32" rx="8" fill="#023047" />
            <path
                d="M11 24V8h6.5a5 5 0 0 1 0 10H11"
                stroke="#FFB703"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
