type ImageSequences = Record<string, string[]>;

function capitalizeID(id: string): string {
    return id
        .split('-')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join('');
}

async function loadImageSequences(): Promise<ImageSequences> {
    const response = await fetch(new URL('/src/jsons/image-sequences.json', import.meta.url));
    if (!response.ok) {
        return {};
    }

    return response.json() as Promise<ImageSequences>;
}

async function preloadImages(imageSequences: ImageSequences): Promise<void> {
    const imageUrls = Object.entries(imageSequences).flatMap(([idName, urls]) => {
        const element = document.getElementById(idName);
        if (!element || urls.length === 0) {
            return [];
        }

        const firstImageUrl = urls[0];
        element.style.setProperty('--bg-animation-name', `mudar${capitalizeID(idName)}`);
        if (firstImageUrl) {
            element.style.backgroundImage = `url('${firstImageUrl}')`;
            element.style.backgroundSize = 'cover';
        }

        return urls;
    });

    await Promise.all(imageUrls.map(imageUrl => {
        const image = new Image();
        image.src = imageUrl;
        return image.decode().catch(() => undefined);
    }));
}

function generateAnimationCSS(imageSequences: ImageSequences): void {
    let css = '';

    for (const [idName, urls] of Object.entries(imageSequences)) {
        if (!document.getElementById(idName) || urls.length === 0) {
            continue;
        }

        const animationName = `mudar${capitalizeID(idName)}`;
        let keyframes = `@keyframes ${animationName} {\n`;

        for (let i = 0; i < urls.length; i++) {
            const percentage = (i / urls.length) * 100;

            keyframes += `    ${percentage}% {\n`;
            keyframes += `        background-image: url('${urls[i]}');\n`;
            keyframes += `        background-size: cover;\n`;
            keyframes += `    }\n`;
        }

        keyframes += `    100% {\n`;
        keyframes += `        background-image: url('${urls[0]}');\n`;
        keyframes += `        background-size: cover;\n`;
        keyframes += `    }\n`;
        keyframes += `}\n\n`;

        css += keyframes;
    }

    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
}

// Pré-carrega os quadros antes de iniciar as animações
document.addEventListener('DOMContentLoaded', async () => {
    const imageSequences = await loadImageSequences();
    await preloadImages(imageSequences);
    generateAnimationCSS(imageSequences);
});