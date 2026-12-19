import '@/styles/globals.css';
import type { AppProps } from 'next/app';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import { WalletProviders } from '@/components/providers/WalletProvider';
import { MainLayout } from '@/components/layout/MainLayout';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export default function App({ Component, pageProps }: AppProps) {
  return (
    <div className={`${plusJakarta.variable} ${jetbrainsMono.variable} font-sans`}>
      <WalletProviders>
        <MainLayout>
          <Component {...pageProps} />
        </MainLayout>
      </WalletProviders>
    </div>
  );
}
