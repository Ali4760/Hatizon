import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const origin = process.env.HAZITON_PUBLIC_URL;
  if (!origin) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/manage", "/checkout", "/track", "/cart"] },
    sitemap: new URL("/sitemap.xml", origin).toString(),
  };
}
