import { Suspense } from "react";
import { BackLink } from "@/app/BackLink";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SemesterTeachers } from "../SemesterTeachers";

type SearchParams = { semester?: string };

export default function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <main>
      <PageHeader title="Weekly grades" description="Choose a subject under its teacher to type in a week's class work." action={<BackLink href="/gradings" label="Back to gradings" />} />
      <Suspense fallback={<div className="flex flex-col gap-4" aria-busy="true"><span role="status" className="sr-only">Loading</span><Skeleton className="h-16 w-80 rounded-xl" /><Skeleton className="h-56 rounded-[1.75rem]" /></div>}>
        <Teachers searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// searchParams and the session are request-time data, so they sit under Suspense (cacheComponents).
async function Teachers({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  return <SemesterTeachers kind="class-work" semester={sp.semester} />;
}
