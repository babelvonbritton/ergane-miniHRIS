"use client";

import { useRef } from "react";
import { startPressPulse } from "@/lib/press-pulse";

export default function LoginSignInButton({ label }: { label: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <button
      ref={buttonRef}
      type="submit"
      className="login-signin press-pulse flex w-full items-center justify-center gap-2 rounded-full bg-button-primary px-5 py-3 font-medium text-button-primary-text hover:bg-button-primary-hover"
      onPointerDown={() => startPressPulse(buttonRef.current)}
    >
      {label}
    </button>
  );
}
