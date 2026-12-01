import Image from "next/image";

type ErganeLockupProps = {
  className?: string;
};

export default function ErganeLockup({ className }: ErganeLockupProps) {
  return (
    <span
      className={className}
      role="img"
      aria-label="Ergane — Simplify HR. Empower People."
    >
      <Image
        src="/images/ergane-lockup-light.png"
        alt=""
        width={854}
        height={319}
        fetchPriority="high"
        className="ergane-lockup-light h-auto w-full"
      />
      <Image
        src="/images/ergane-lockup-dark.png"
        alt=""
        width={854}
        height={319}
        fetchPriority="high"
        className="ergane-lockup-dark h-auto w-full"
      />
    </span>
  );
}
