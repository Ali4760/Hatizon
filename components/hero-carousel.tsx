"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { CatalogImage } from "./catalog-image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatPkr } from "@/lib/commerce";

export interface HeroSlide {
  id: string;
  name: string;
  href: string;
  image: string;
  price: number;
  fromPrice: boolean;
  campaignImage: boolean;
}

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [active, setActive] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visible, setVisible] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const index = active % slides.length;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);

    const panel = panelRef.current;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });
    if (panel) observer.observe(panel);
    return () => {
      preference.removeEventListener("change", updatePreference);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (slides.length < 2 || reducedMotion || !visible) return;
    const timer = window.setInterval(() => {
      if (document.hidden || panelRef.current?.matches(":focus-within")) return;
      setActive((current) => (current + 1) % slides.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [slides.length, index, reducedMotion, visible]);

  function move(direction: number) {
    setActive((current) => (current + direction + slides.length) % slides.length);
  }

  return (
    <div className="hero-art hero-carousel" ref={panelRef} role="region" aria-roledescription="carousel" aria-label="Gym and tech products">
      <div className="hero-slides" style={{ transform: `translateX(-${index * 100}%)` }} aria-live="off">
        {slides.map((slide, position) => (
          <div className={`hero-slide${slide.campaignImage ? " hero-slide-campaign" : ""}`} key={slide.id} aria-hidden={position !== index}>
            <Link className="hero-slide-link" href={slide.href} tabIndex={position === index ? 0 : -1} aria-label={`Shop ${slide.name}`}>
              <CatalogImage src={slide.image} alt={slide.name} fill preload={position === 0} loading={position === 0 ? undefined : "eager"} sizes="(max-width: 650px) 94vw, (max-width: 1290px) 52vw, 670px" />
              <span className="hero-slide-caption"><strong>{slide.name}</strong><span>{slide.fromPrice && "From "}{formatPkr(slide.price)}</span></span>
            </Link>
          </div>
        ))}
      </div>
      {slides.length > 1 && <div className="hero-carousel-controls" role="group" aria-label="Product slides">
        <button type="button" onClick={() => move(-1)} aria-label="Previous product"><ChevronLeft size={17} aria-hidden="true" /></button>
        <div className="hero-slide-dots">
          {slides.map((slide, position) => <button key={slide.id} type="button" aria-label={`Show ${slide.name}`} aria-current={position === index ? "true" : undefined} onClick={() => setActive(position)}><span /></button>)}
        </div>
        <button type="button" onClick={() => move(1)} aria-label="Next product"><ChevronRight size={17} aria-hidden="true" /></button>
      </div>}
    </div>
  );
}
