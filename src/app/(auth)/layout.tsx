import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-10 text-center">
          <Logo />
        </div>
        <div className="rounded-2xl border border-line bg-white p-8 shadow-sm">{children}</div>
      </div>
    </div>
  );
}
