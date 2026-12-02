"use client";

import { Eraser } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/crm/form-state";
import { cn } from "@/lib/utils";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

/** Typed or drawn signature, consent checkbox and the sign button. */
export function SignForm({ action, defaultName }: { action: Action; defaultName: string }) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [method, setMethod] = useState<"typed" | "drawn">("typed");
  const [name, setName] = useState(defaultName);
  const [hasDrawing, setHasDrawing] = useState(false);
  const [consented, setConsented] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const errors = state?.fieldErrors ?? {};

  useEffect(() => {
    if (method !== "drawn") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#263252";
    let drawing = false;
    const point = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    const down = (e: PointerEvent) => {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      const [x, y] = point(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.1, y + 0.1);
      ctx.stroke();
      setHasDrawing(true);
    };
    const move = (e: PointerEvent) => {
      if (!drawing) return;
      const [x, y] = point(e);
      ctx.lineTo(x, y);
      ctx.stroke();
    };
    const up = () => {
      drawing = false;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [method]);

  const clear = () => {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawing(false);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        data.set("method", method);
        if (method === "drawn" && hasDrawing && canvasRef.current) {
          data.set("signatureImage", canvasRef.current.toDataURL("image/png"));
        }
        startTransition(() => dispatch(data));
      }}
      className="space-y-6"
    >
      <div>
        <Label htmlFor="signerName" className="mb-2">
          Your full name
        </Label>
        <Input
          id="signerName"
          name="signerName"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={errors.signerName ? true : undefined}
          aria-describedby={errors.signerName ? "signerName-error" : undefined}
        />
        {errors.signerName && (
          <p id="signerName-error" className="mt-1.5 text-xs text-destructive">
            {errors.signerName}
          </p>
        )}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Signature</legend>
        <div role="radiogroup" className="mb-3 flex gap-6 border-b border-border text-sm">
          {(["typed", "drawn"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={method === m}
              onClick={() => setMethod(m)}
              className={cn(
                "-mb-px border-b-2 pb-2",
                method === m
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {m === "typed" ? "Type it" : "Draw it"}
            </button>
          ))}
        </div>
        {method === "typed" ? (
          <div className="flex h-32 items-end border border-border bg-card px-5 pb-5">
            <span className="w-full truncate border-b border-foreground/40 pb-1 text-3xl font-light italic">
              {name || " "}
            </span>
          </div>
        ) : (
          <div>
            <div className="relative h-40 border border-border bg-card">
              <canvas
                ref={canvasRef}
                aria-label="Draw your signature here"
                className="absolute inset-0 h-full w-full touch-none"
              />
              {!hasDrawing && (
                <span className="pointer-events-none absolute inset-x-5 bottom-5 border-b border-foreground/30 pb-1 text-sm text-muted-foreground">
                  Sign here with your finger, pen or mouse
                </span>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clear}
              className="mt-2 text-muted-foreground"
            >
              <Eraser data-icon="inline-start" />
              Clear
            </Button>
          </div>
        )}
        {errors.signatureImage && (
          <p className="mt-1.5 text-xs text-destructive">{errors.signatureImage}</p>
        )}
      </fieldset>

      <div>
        <label className="flex items-start gap-3 text-[0.95rem]">
          <input
            type="checkbox"
            name="consent"
            checked={consented}
            onChange={(e) => setConsented(e.target.checked)}
            className="mt-1 size-4 accent-[#3e5079]"
            aria-describedby="consent-help"
          />
          <span>I agree to sign electronically</span>
        </label>
        <p id="consent-help" className="mt-2 pl-7 text-xs leading-relaxed text-muted-foreground">
          Your electronic signature has the same intent as a handwritten one. We record your name,
          the time, your IP address and browser, and a fingerprint of this exact text.{" "}
          <Link href="/e-signatures" target="_blank" className="underline underline-offset-4">
            About e-signatures
          </Link>
        </p>
        {errors.consent && !consented && (
          <p className="mt-1.5 pl-7 text-xs text-destructive">{errors.consent}</p>
        )}
      </div>

      {state?.error && (
        <p
          role="alert"
          className="border border-destructive/30 bg-card px-3 py-2 text-sm text-destructive"
        >
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto sm:px-8">
        {pending ? "Signing…" : "Sign contract"}
      </Button>
    </form>
  );
}
