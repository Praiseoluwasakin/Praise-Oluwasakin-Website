const fs = require('fs');
const path = require('path');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(function(file) {
        file = dir + '/' + file;
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) { 
            results = results.concat(walk(file));
        } else { 
            if (file.endsWith('.js') || file.endsWith('.html')) {
                results.push(file);
            }
        }
    });
    return results;
}

const files = walk('./src');
files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    let original = content;

    content = content.replace(/text-brand-navy\/60/g, 'text-brand-navy/80');
    content = content.replace(/text-accent uppercase/g, 'text-accent font-bold uppercase');
    
    content = content.replace(/className="w-4 h-4"/g, 'className="w-4 h-4" aria-hidden="true"');
    content = content.replace(/className="w-5 h-5"/g, 'className="w-5 h-5" aria-hidden="true"');
    content = content.replace(/className="w-6 h-6/g, 'aria-hidden="true" className="w-6 h-6');

    content = content.replace(/role=\{p\.url \? "link" : "article"\}/g, 'role={p.url ? "button" : "article"}');
    content = content.replace(/role="link"/g, 'role="button"');

    if (content !== original) {
        fs.writeFileSync(file, content, 'utf8');
        console.log(`Updated ${file}`);
    }
});
