"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CheckoutBreadcrumb, CommerceNote, RECENT_ORDER_KEY } from "@/components/cart-ui";

function privateOrderPath(value: string): string | undefined {
  try {
    const url = new URL(value.trim(), window.location.origin);
    if (url.origin === window.location.origin && /^\/track\/[A-Za-z0-9_-]{24,160}\/?$/.test(url.pathname)) {
      return url.pathname;
    }
  } catch {
    // Invalid links are handled by the form.
  }
}

export function TrackLookup() {
  const router = useRouter();
  const [recent, setRecent] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const value = window.sessionStorage.getItem(RECENT_ORDER_KEY);
      if (value) setRecent(privateOrderPath(value) ?? "");
    } catch {
      // A saved link can still be pasted into the form.
    }
  }, []);

  function findOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("order-link");
    const path = typeof value === "string" ? privateOrderPath(value) : undefined;
    if (path) router.push(path);
    else setError("Enter the complete Haziton tracking link from your order confirmation.");
  }

  return (
    <main className="commerce-shell">
      <CheckoutBreadcrumb page="Track order" />
      <header className="commerce-page-heading"><h1>Track your order</h1></header>

      <section className="commerce-panel commerce-track-lookup">
        <h2>Open your order link</h2>
        <p>Use your private tracking link to check payment and delivery status.</p>
        <form onSubmit={findOrder}>
          <div className="commerce-field">
            <label htmlFor="order-link">Order link</label>
            <input name="order-link" id="order-link" inputMode="url" autoComplete="off" spellCheck={false} required maxLength={512} onChange={() => setError("")} />
          </div>
          {error && <CommerceNote error>{error}</CommerceNote>}
          <button type="submit" className="commerce-button commerce-button-primary">View order</button>
        </form>
        {recent && <p className="commerce-policy"><Link href={recent} className="commerce-text-link">Open your most recent order</Link></p>}
        <p className="commerce-policy">Need help finding your link? <Link href="/help/contact" className="commerce-text-link">Contact support</Link></p>
      </section>
    </main>
  );
}
