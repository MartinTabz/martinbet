import type { Metadata, Viewport } from 'next';
import { Montserrat } from 'next/font/google';
import './globals.css';

const montserrat = Montserrat({ subsets: ['latin', 'latin-ext'], variable: '--font-montserrat' });

export const metadata: Metadata = {
  title: { default: 'MartinBet', template: '%s · MartinBet' },
  description: 'Soukromé kasíno pro kámoše. Hraje se o Martiny.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#111214' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="cs" className={montserrat.variable}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
