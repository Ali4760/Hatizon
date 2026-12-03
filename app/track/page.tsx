import type { Metadata } from "next";
import { TrackLookup } from "./track-lookup";
import "../cart/commerce.css";

export const metadata: Metadata = {
  title: "Track your order",
  robots: { index: false, follow: false },
};

export default function TrackPage() {
  return <TrackLookup />;
}
