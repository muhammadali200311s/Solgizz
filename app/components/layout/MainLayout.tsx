'use client';

import Link from 'next/link';
import { useRouter } from 'next/router';
import { ReactNode } from 'react';
import { Header } from './Header';
import { Footer } from './Footer';

interface MainLayoutProps {
  children: ReactNode;
}

const DOCK_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/tools', label: 'Tools' },
  { href: '/tools/token-creator', label: 'Creator' },
  { href: '/tools/swap', label: 'Swap' },
  { href: '/tools/claim-center', label: 'Claims' },
  { href: '/settings', label: 'RPC' },
];

export function MainLayout({ children }: MainLayoutProps) {
  const router = useRouter();

  const isActive = (href: string) => {
    if (href === '/') return router.pathname === '/';
    if (href === '/tools') return router.pathname === '/tools';
    return router.asPath.startsWith(href);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-white text-[#1C1C1E]">
      <Header />
      <main className="flex-1 w-full">
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
          {children}
        </div>
      </main>

      {/* Dmazing-inspired floating dark capsule dock */}
      <nav
        aria-label="Quick navigation"
        className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-[#262626] p-1 shadow-[0_14px_40px_rgba(0,0,0,0.28)]"
      >
        <Link
          href="/"
          aria-label="Solgizz Home"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#1C1C1E] text-white transition-transform hover:scale-105"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5 7.5H16.5L19 5H7.5L5 7.5Z" fill="currentColor" />
            <path d="M5 13.5H16.5L19 11H7.5L5 13.5Z" fill="#6F77DC" />
            <path d="M5 19.5H16.5L19 17H7.5L5 19.5Z" fill="#2C64FC" />
          </svg>
        </Link>
        <div className="flex items-center gap-0.5 rounded-full bg-[#3D3D3D] px-1.5 py-1">
          {DOCK_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-full px-2.5 sm:px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-[#1C1C1E]'
                    : 'text-white/90 hover:text-white/65'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <Footer />
    </div>
  );
}
