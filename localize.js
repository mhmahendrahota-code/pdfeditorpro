const fs = require('fs');
const path = require('path');

const libsDir = path.join(__dirname, 'libs');
const fontsDir = path.join(libsDir, 'fonts');

// Helper to make directory
if (!fs.existsSync(libsDir)) fs.mkdirSync(libsDir);
if (!fs.existsSync(fontsDir)) fs.mkdirSync(fontsDir);

// Helper to copy file
function copyFile(src, dest) {
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    console.log(`Copied: ${path.basename(src)} -> libs/`);
  } else {
    console.error(`Source not found: ${src}`);
  }
}

// Copy primary assets
copyFile(
  path.join(__dirname, 'node_modules', 'pdfjs-dist', 'build', 'pdf.min.js'),
  path.join(libsDir, 'pdf.min.js')
);
copyFile(
  path.join(__dirname, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.js'),
  path.join(libsDir, 'pdf.worker.min.js')
);
copyFile(
  path.join(__dirname, 'node_modules', 'pdf-lib', 'dist', 'pdf-lib.min.js'),
  path.join(libsDir, 'pdf-lib.min.js')
);
copyFile(
  path.join(__dirname, 'node_modules', 'bootstrap-icons', 'font', 'bootstrap-icons.min.css'),
  path.join(libsDir, 'bootstrap-icons.min.css')
);

// Copy bootstrap icons font files
const srcFontsDir = path.join(__dirname, 'node_modules', 'bootstrap-icons', 'font', 'fonts');
if (fs.existsSync(srcFontsDir)) {
  fs.readdirSync(srcFontsDir).forEach(file => {
    fs.copyFileSync(
      path.join(srcFontsDir, file),
      path.join(fontsDir, file)
    );
  });
  console.log('Copied Bootstrap Icons font files to libs/fonts/');
}
