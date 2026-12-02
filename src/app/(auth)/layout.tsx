import { ContourSky } from "@/components/contour-sky";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          {children}
        </div>
      </div>
      <div className="relative hidden overflow-hidden lg:block">
        <ContourSky id="auth" className="absolute inset-0 h-full w-full" bands={10} seed={12} />
        <p className="type-display absolute right-12 bottom-12 max-w-sm text-right text-[3.25rem] text-dawn">
          Every inquiry, booked and paid.
        </p>
      </div>
    </div>
  );
}
