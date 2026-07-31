const fs = require('fs');
let doc = fs.readFileSync('src/pages/_document.js', 'utf8');
doc = doc.replace(/\s*\{\/\* Brand fonts \*\/\}\s*<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com" \/>\s*<link\s*rel="preconnect"\s*href="https:\/\/fonts\.gstatic\.com"\s*crossOrigin="anonymous"\s*\/>\s*<link\s*href="https:\/\/fonts\.googleapis\.com\/css2\?family=Montserrat:wght@400;500;600&family=Syne:wght@600;700;800&display=swap"\s*rel="stylesheet"\s*\/>/m, '');
fs.writeFileSync('src/pages/_document.js', doc, 'utf8');

let app = fs.readFileSync('src/pages/_app.js', 'utf8');
if (!app.includes('next/font/google')) {
  app = app.replace('import { DefaultSeo } from "next-seo";', 
`import { DefaultSeo } from "next-seo";
import { Montserrat, Syne } from 'next/font/google';

const montserrat = Montserrat({
  subsets: ['latin'],
  display: 'swap',
});

const syne = Syne({
  subsets: ['latin'],
  display: 'swap',
});`);

  app = app.replace('<Component {...pageProps} />', 
`<main className={\`\${montserrat.className} \${syne.className}\`}>
        <Component {...pageProps} />
      </main>`);
  fs.writeFileSync('src/pages/_app.js', app, 'utf8');
}
