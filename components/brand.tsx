import Image from "next/image";
import Link from "next/link";

export function Brand({ dark = false, className = "" }: { dark?: boolean; className?: string }) {
  return (
    <Link href="/" className={`store-brand${dark ? " store-brand-dark" : ""}${className ? ` ${className}` : ""}`} aria-label="Haziton home">
      <Image src="/haziton-logo.webp" alt="Haziton" width={1000} height={158} sizes="(max-width: 650px) 180px, 200px" className="brand-logo" />
    </Link>
  );
}
