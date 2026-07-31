// pages/_app.js
import "@/styles/globals.css";
import Head from "next/head";
import { DefaultSeo } from "next-seo";
import { Montserrat, Syne } from 'next/font/google';

const montserrat = Montserrat({
  subsets: ['latin'],
  display: 'swap',
});

const syne = Syne({
  subsets: ['latin'],
  display: 'swap',
});

const DEFAULT_SEO = {
  title: "Praise Oluwasakin | Frontend & Shopify Developer",
  description:
    "Frontend & Shopify developer helping e‑commerce brands ship fast, conversion-focused stores with React, Next.js, Tailwind CSS, and Shopify Liquid.",
  openGraph: {
    type: "website",
    url: "https://praise-oluwasakin-website.vercel.app/",
    title: "Praise Oluwasakin | Frontend & Shopify Developer",
    description:
      "Frontend & Shopify developer helping e‑commerce and DTC brands ship modern, high-performing storefronts with React, Next.js, Tailwind CSS, and Shopify.",
    images: [
      {
        url: "https://praise-oluwasakin-website.vercel.app/profile.webp",
        width: 1200,
        height: 630,
        alt: "Praise Oluwasakin (Praise Ibukunoluwa Oluwasakin) Portfolio Preview",
      },
    ],
    site_name: "Praise Oluwasakin Portfolio",
  },
  twitter: {
    handle: "@mayorcodes",
    site: "@mayorcodes",
    cardType: "summary_large_image",
  },
  additionalMetaTags: [
    {
      name: "keywords",
      content: "Praise Oluwasakin, Praise Ibukunoluwa Oluwasakin, Praise Ibukunoluwa, Ibukunoluwa, Ibukunoluwa Oluwasakin, Frontend Developer, Shopify Developer, Shopify Expert, React, Next.js, Tailwind CSS, Shopify Liquid",
    },
    {
      name: "author",
      content: "Praise Ibukunoluwa Oluwasakin",
    },
  ],
};

export default function App({ Component, pageProps }) {
  return (
    <>
      <DefaultSeo {...DEFAULT_SEO} />
      <Head>
        {/* Structured data (JSON-LD) — optional: remove birthDate if you want privacy */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Person",
              name: "Praise Oluwasakin",
              givenName: "Praise",
              additionalName: "Ibukunoluwa",
              familyName: "Oluwasakin",
              alternateName: [
                "Praise Ibukunoluwa Oluwasakin",
                "Praise Ibukunoluwa",
                "Ibukunoluwa Oluwasakin",
                "Ibukunoluwa"
              ],
              url: "https://praise-oluwasakin-website.vercel.app/",
              sameAs: [
                "https://twitter.com/mayorcodes",
                "https://www.linkedin.com/in/praise-oluwasakin-409306239/",
                "https://github.com/Praiseoluwasakin",
              ],
              jobTitle: "Frontend Developer & Shopify Expert",
              // "birthDate": "YYYY-10-15" // optional - add a full YYYY if you want it in structured data
            }),
          }}
        />
      </Head>

      <main className={`${montserrat.className} ${syne.className}`}>
        <Component {...pageProps} />
      </main>
    </>
  );
}
