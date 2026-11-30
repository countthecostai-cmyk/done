import { SkeletonBar, SkeletonPage } from "@/components/Skeleton";

// App-wide loading state for routes without their own skeleton: a thin
// progress line and a quiet page outline, not a full-screen flash.
export default function RootLoading() {
  return (
    <SkeletonPage>
      <div className="route-progress" aria-hidden="true" />
      <div className="mx-auto max-w-4xl space-y-4 px-6 py-12" aria-hidden="true">
        <SkeletonBar className="h-8 w-56" />
        <SkeletonBar className="h-4 w-80 max-w-full" />
        <SkeletonBar className="mt-6 h-32 w-full rounded-2xl" />
      </div>
    </SkeletonPage>
  );
}
