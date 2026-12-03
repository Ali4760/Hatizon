import Image from "next/image";
import Link from "next/link";

export function Brand({ dark = false, className = "" }: { dark?: boolean; className?: string }) {
  return (
    <Link href="/" className={`store-brand${dark ? " store-brand-dark" : ""}${className ? ` ${className}` : ""}`} aria-label="Hatizon home">
      <Image src="/hatizon-logo.webp" alt="Hatizon" width={1000} height={157} sizes="(max-width: 650px) 180px, 200px" className="brand-logo" />
      <span className="brand-dot" aria-hidden="true" />
    </Link>
  );
}
