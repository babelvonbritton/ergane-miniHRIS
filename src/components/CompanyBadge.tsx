// A small gold pill naming the company a public careers
// posting belongs to. The shared careers page lists every
// company's published postings, so each card carries its
// company visibly instead of a faint line of muted text.
export default function CompanyBadge({ name }: { name: string }) {
  return (
    <span className="inline-block shrink-0 rounded-full border border-ergane-gold/40 bg-ergane-gold/10 px-2.5 py-1 text-xs font-medium">
      {name}
    </span>
  );
}
