"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Brand } from "@/components/brand";

export function ManagerLogin({ demo, configured, requiresCode }: {
  demo: boolean; configured: boolean; requiresCode: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(credentials: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(credentials),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Manager sign-in failed.");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Manager sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void signIn(Object.fromEntries(new FormData(event.currentTarget)));
  }

  return (
    <div className="hz-manager hz-manager-login">
      <Brand className="hz-manager-logo" />
      <section className="hz-login-panel">
        <div className="hz-login-icon"><LockKeyhole size={25} /></div>
        <h1>Store manager</h1>
        <p>Manage your catalog, orders, and payment reviews.</p>
        {configured && <form onSubmit={submit} className="hz-login-form">
          <label>Email<input type="email" name="email" autoComplete="username" maxLength={254} required /></label>
          <label>Password<input type="password" name="password" autoComplete="current-password" maxLength={256} required /></label>
          {requiresCode && <label>Authenticator code<input inputMode="numeric" name="code" pattern="[0-9]{6}"
            autoComplete="one-time-code" maxLength={6} required /></label>}
          <button className="hz-btn hz-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>}
        {demo && <button className={`hz-btn ${configured ? "" : "hz-primary"}`} disabled={busy}
          onClick={() => void signIn({ demo: true })}>{busy ? "Opening…" : "Enter local demo"}</button>}
        {!configured && !demo && <p className="hz-manager-notice">Manager access is awaiting owner setup.</p>}
        {error && <p className="hz-manager-error" role="alert">{error}</p>}
        <Link className="hz-manager-back" href="/">Visit storefront</Link>
      </section>
    </div>
  );
}
