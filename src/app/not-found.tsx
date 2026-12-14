import { Compass } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600">
        <Compass className="size-7" />
      </div>
      <h1 className="text-2xl font-semibold text-navy-950">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-navy-500">The page you are looking for does not exist or you do not have access to it.</p>
      <ButtonLink href="/dashboard" className="mt-6">Back to dashboard</ButtonLink>
    </div>
  );
}
