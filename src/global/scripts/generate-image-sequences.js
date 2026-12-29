const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.join(__dirname, '..', '..', '..');
const imagesRoot = path.join(projectRoot, 'src', 'images', 'links');
const outputPath = path.join(projectRoot, 'src', 'jsons', 'image-sequences.json');
const supportedExtensions = new Set(['.avif', '.gif', '.jfif', '.jpeg', '.jpg', '.png', '.webp']);
const imageSequences = {};

for (const entry of fs.readdirSync(imagesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
        continue;
    }

    const directoryPath = path.join(imagesRoot, entry.name);
    const frames = fs.readdirSync(directoryPath, { withFileTypes: true })
        .filter(file => file.isFile() && supportedExtensions.has(path.extname(file.name).toLowerCase()))
        .map(file => ({
            fileName: file.name,
            frameNumber: Number(file.name.match(/(\d+)(?=\.[^.]+$)/)?.[0])
        }))
        .filter(frame => Number.isInteger(frame.frameNumber))
        .sort((first, second) => first.frameNumber - second.frameNumber);

    if (frames.length > 0) {
        imageSequences[entry.name] = frames.map(({ fileName }) => `/src/images/links/${entry.name}/${fileName}`);
    }
}

fs.writeFileSync(outputPath, `${JSON.stringify(imageSequences, null, 2)}\n`);