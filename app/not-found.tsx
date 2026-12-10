import Link from "next/link";
import { Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LottiePlayer } from "@/components/lottie-player";

// Unknown URLs and every notFound(). Only signed-in people get here (the proxy sends others to /login), and "/"
// takes each role to its own home.
export default function NotFound() {
  return (
    <section aria-labelledby="not-found" className="mx-auto flex max-w-3xl flex-col items-center rounded-[1.75rem] border border-border/70 bg-card px-6 py-10 text-center">
      <LottiePlayer name="page-not-found" className="aspect-[3/2] w-full max-w-md" />
      <h1 id="not-found" className="mt-2 font-heading text-3xl font-bold">Page not found</h1>
      <p className="mt-2 max-w-md text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or was moved. Check the address, or go back to your home page.
      </p>
      <Button asChild className="mt-6">
        <Link href="/"><Home aria-hidden="true" />Go to home</Link>
      </Button>
    </section>
  );
}
