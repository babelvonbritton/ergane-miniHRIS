type ErganeMarkProps = {
  className?: string;
};

export default function ErganeMark({ className }: ErganeMarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="Ergane"
    >
      <text
        x="4"
        y="50"
        fontSize="54"
        fontFamily="'Playfair Display', Georgia, serif"
        fontWeight="600"
        fill="currentColor"
      >
        e
      </text>
      <circle cx="48" cy="11" r="5" fill="#C0A062" />
      <path
        d="M45 47 C 55 36 57 23 51 13 C 47 23 43 35 39 45 Z"
        fill="#C0A062"
      />
    </svg>
  );
}
