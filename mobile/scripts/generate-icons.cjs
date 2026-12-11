const sharp = require("sharp");
const { Buffer } = require("node:buffer");
const path = require("node:path");
const fs = require("node:fs/promises");
const lens = `<path d="M280 345h95l38-58h198l38 58h95c36 0 62 26 62 62v261c0 36-26 62-62 62H280c-36 0-62-26-62-62V407c0-36 26-62 62-62Z" fill="none" stroke="white" stroke-width="40" stroke-linejoin="round"/><circle cx="512" cy="525" r="111" fill="none" stroke="white" stroke-width="37"/><path d="m450 525 43 43 83-86" fill="none" stroke="white" stroke-width="35" stroke-linecap="round" stroke-linejoin="round"/>`;
async function render(name, size, background = true) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${background ? '<rect width="1024" height="1024" rx="220" fill="#197E6D"/>' : ""}${lens}</svg>`;
  await sharp(Buffer.from(svg))
    .resize(size, size)
    .png()
    .toFile(path.join("assets", name));
}
(async () => {
  await fs.mkdir("assets", { recursive: true });
  await render("icon.png", 1024);
  await render("android-icon-foreground.png", 1024, false);
  await render("android-icon-monochrome.png", 1024, false);
  await render("favicon.png", 64);
})();
