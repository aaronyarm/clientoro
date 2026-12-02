import { Logo } from "@/components/logo";
import { PipelinePreview } from "@/components/pipeline-preview";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col bg-card px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          {children}
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-primary lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,rgb(255_255_255/0.16),transparent_45%)]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-primary-foreground">
          <p className="type-display max-w-md text-[3.4rem] text-white">
            Every inquiry, booked and paid.
          </p>
          <div className="-mr-24 rotate-[-4deg]">
            <PipelinePreview />
          </div>
        </div>
      </div>
    </div>
  );
}
