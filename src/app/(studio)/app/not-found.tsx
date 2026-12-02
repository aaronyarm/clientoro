import Link from "next/link";

export default function StudioNotFound() {
  return (
    <div className="max-w-lg rounded-2xl border border-line bg-white p-8">
      <h1 className="font-display text-2xl font-semibold">Not found</h1>
      <p className="mt-2 text-muted">
        This page doesn&apos;t exist in your studio. It may have been deleted, or the link is wrong.
      </p>
      <Link
        href="/app"
        className="mt-5 inline-block text-sm font-medium underline underline-offset-4"
      >
        Back to overview
      </Link>
    </div>
  );
}
