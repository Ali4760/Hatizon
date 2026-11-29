import Link from "next/link";

export default function NotFound() {
  return (
    <main className="store-container support-page">
      <h1 className="display-title">Page unavailable</h1>
      <p>This link may have changed. You can browse the current catalog or return home.</p>
      <Link className="store-button store-button-primary" href="/shop">Browse products</Link>
      <Link className="store-button store-button-quiet" href="/">Go home</Link>
    </main>
  );
}
