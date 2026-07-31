const fs = require('fs');

function fixImages(filePath) {
    let content = fs.readFileSync(filePath, 'utf8');
    let original = content;

    if (!content.includes('import Image from "next/image"') && !content.includes("import Image from 'next/image'")) {
        content = content.replace(/(import .*?;?\n)/, '$1import Image from "next/image";\n');
    }

    // Replace <img ... /> with <Image ... />
    // Specifically targeting the ones with className="w-full h-full object-cover" or similar
    
    // For profile.webp
    content = content.replace(
        /<img\s+src="\/profile\.webp"\s+alt="(.*?)"\s+className="(.*?)"\s*\/>/g,
        '<Image src="/profile.webp" alt="$1" className="$2" width={768} height={959} sizes="(max-width: 768px) 100vw, 50vw" priority />'
    );

    // For PO-Logo.png
    content = content.replace(
        /<img\s+src="\/PO-Logo\.png"\s+alt="(.*?)"\s+className="(.*?)"\s*\/>/g,
        '<Image src="/PO-Logo.png" alt="$1" className="$2" width={80} height={80} priority />'
    );

    // For projects (p.media)
    content = content.replace(
        /<img\s+src=\{p\.media\}\s+alt=\{p\.title\}\s+className="(.*?)"\s+onError=\{([^}]+)\}\s*\/>/g,
        '<Image src={p.media} alt={p.title} className="$1" fill sizes="(max-width: 768px) 100vw, 33vw" onError={$2} />'
    );

    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf8');
        console.log(`Updated ${filePath}`);
    }
}

fixImages('src/pages/index.js');
