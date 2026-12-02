import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { LoadDemo } from "@/components/load-demo";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <AuthForm mode="login" />
      {process.env.NODE_ENV === "development" && <LoadDemo />}
    </>
  );
}
