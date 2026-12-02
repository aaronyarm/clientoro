import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function StudioNotFound() {
  return (
    <div className="max-w-lg pt-8">
      <h1 className="type-display text-[3.25rem]">Not found</h1>
      <p className="mt-3 text-muted-foreground">
        This page isn&apos;t in your studio. It may have been deleted, or the link is wrong.
      </p>
      <Button asChild size="lg" variant="outline" className="mt-6">
        <Link href="/app">Back to Today</Link>
      </Button>
    </div>
  );
}
