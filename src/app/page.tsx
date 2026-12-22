'use client';

import { useState, useEffect, useRef } from 'react';
import { FullScreenNav } from '../components/navigation/FullScreenNav';
import { HamburgerButton } from '../components/navigation/HamburgerButton';
import { AboutSection } from '../components/about/AboutSection';
import { ContactSection } from '../components/contact/ContactSection';
import { LandingSection } from '../components/landing/LandingSection';
import { ScrollContainer } from '../components/layout/ScrollContainer';
import { scrollToAbout, scrollToContact } from '@/lib/utils';

export default function Home() {
  const [isAboutMenuOpen, setIsAboutMenuOpen] = useState(false);
  const [isPastLanding, setIsPastLanding] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    // The page itself never scrolls, so scroll keys need focus in here.
    if (document.activeElement === document.body) {
      container.focus({ preventScroll: true });
    }

    let rafId: number | undefined;

    // Landing light, about dark, contact light
    const checkScrollPosition = () => {
      rafId = undefined;
      const scrollY = container.scrollTop;
      const viewportHeight = window.innerHeight;

      if (scrollY < viewportHeight * 0.9) {
        setIsDarkTheme(false);
        setIsPastLanding(false);
      } else if (scrollY < viewportHeight * 1.9) {
        setIsDarkTheme(true);
        setIsPastLanding(true);
      } else {
        setIsDarkTheme(false);
        setIsPastLanding(true);
      }
    };

    const handleScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(checkScrollPosition);
    };

    checkScrollPosition();
    container.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      container.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const handleMenuToggle = () => {
    setIsAboutMenuOpen(!isAboutMenuOpen);
  };

  return (
    <>
      <FullScreenNav
        isOpen={isAboutMenuOpen}
        onClose={() => setIsAboutMenuOpen(false)}
      />

      {isPastLanding && (
        <HamburgerButton
          onClick={handleMenuToggle}
          isPastLanding={isPastLanding}
          isDarkTheme={isDarkTheme}
          isNavOpen={isAboutMenuOpen}
        />
      )}

      <ScrollContainer ref={scrollContainerRef}>
        <LandingSection
          onScrollToAbout={scrollToAbout}
          onScrollToContact={scrollToContact}
          containerRef={scrollContainerRef}
        />

        <AboutSection />

        <ContactSection />
      </ScrollContainer>
    </>
  );
}
