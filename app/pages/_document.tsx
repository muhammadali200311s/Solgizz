import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
      </Head>
      <body className="bg-white text-[#1C1C1E] antialiased selection:bg-[#007AFF] selection:text-white">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
