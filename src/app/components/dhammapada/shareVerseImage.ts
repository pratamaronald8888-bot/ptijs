import { toPng } from "html-to-image";

export async function downloadDhammapadaShareImage(
  element: HTMLElement,
  canonicalVerseNumber: number | string
) {
  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#f8f1e5",
  });

  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `dhammapada-verse-${canonicalVerseNumber}.png`;
  link.click();
}
