import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <p className="kicker">404 · Not in this edition</p>
      <h1 className="mt-3 font-serif text-[64px] leading-none">No such market.</h1>
      <p className="mt-4 text-ink-2">It may be on another cluster, or the link is off by a digit.</p>
      <Link href="/" className="mt-8 inline-flex h-11 items-center rounded-full bg-ink px-6 font-semibold text-paper">
        Back to the front page
      </Link>
    </div>
  );
}
