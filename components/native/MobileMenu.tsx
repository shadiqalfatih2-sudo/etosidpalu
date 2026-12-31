'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';

export function MobileMenu() {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const closeMenu = () => {
    if (detailsRef.current) detailsRef.current.open = false;
  };

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const details = detailsRef.current;
      if (!details?.open) return;
      if (event.target instanceof Node && !details.contains(event.target)) {
        details.open = false;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu();
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <details ref={detailsRef} className="etos-mobile-menu">
      <summary aria-label="Buka navigasi">
        <span className="etos-menu-icon" aria-hidden="true"><i /><i /><i /></span>
        <span className="etos-menu-label">Menu</span>
      </summary>
      <nav className="etos-mobile-menu-panel" aria-label="Navigasi mobile">
        <a href="/" data-etos-section-target="beranda" onClick={closeMenu}>Beranda</a>
        <a href="/#tentang" data-etos-section-target="tentang" onClick={closeMenu}>Tentang</a>
        <a href="/#program" data-etos-section-target="program" onClick={closeMenu}>Program</a>
        <a href="/#awardee" data-etos-section-target="awardee" onClick={closeMenu}>Awardee</a>
        <a href="/#publikasi" data-etos-section-target="publikasi" onClick={closeMenu}>Publikasi</a>
        <Link href="/admin" className="etos-mobile-admin" onClick={closeMenu}>Admin</Link>
        <Link href="/kirim-tulisan" className="etos-mobile-cta" onClick={closeMenu}>Kirim Tulisan</Link>
      </nav>
    </details>
  );
}
