/**
 * What a reader meets: every visible word of the page on screen, with its colour and the colour
 * drawn behind it (WCAG 2.2 AA: 4.5, or 3 for large words). Words over a picture or a gradient
 * are left out, and so is a disabled control.
 */
export const faintWords = (page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    const seen = new Map();
    /** Any CSS colour as [r, g, b, a], by drawing it. */
    const rgba = (colour) => {
      if (!seen.has(colour)) {
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = colour;
        pen.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
        seen.set(colour, [r, g, b, a / 255]);
      }
      return seen.get(colour);
    };
    const over = (top, under) =>
      [0, 1, 2].map((at) => top[at] * top[3] + under[at] * (1 - top[3])).concat(1);
    const light = (colour) => {
      const [r, g, b] = colour.slice(0, 3).map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => {
      const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
      return (high + 0.05) / (low + 0.05);
    };
    /** The colour behind `element`, or null when a picture or a gradient is there. */
    const ground = (element) => {
      const layers = [];
      for (let at = element; at; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (style.backgroundImage !== "none") return null;
        const colour = rgba(style.backgroundColor);
        if (colour[3] > 0) layers.push(colour);
        if (colour[3] === 1) break;
      }
      return layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255, 1]);
    };
    const faded = (element) => {
      for (let at = element; at; at = at.parentElement)
        if (Number(getComputedStyle(at).opacity) < 1 || at.matches(":disabled")) return true;
      return false;
    };
    const found = new Map();
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) {
      const text = words.currentNode.textContent.trim();
      const element = words.currentNode.parentElement;
      if (!/[\p{L}\p{N}]/u.test(text) || !element.checkVisibility()) continue;
      const box = element.getBoundingClientRect();
      if (box.width < 2 || box.height < 2 || box.right <= 0 || box.left >= innerWidth) continue;
      const style = getComputedStyle(element);
      const behind = ground(element);
      if (!behind || faded(element)) continue;
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const ratio = contrast(over(rgba(style.color), behind), behind);
      if (ratio >= (large ? 3 : 4.5)) continue;
      found.set(`${text.slice(0, 40)} · ${style.color}`, Math.round(ratio * 100) / 100);
    }
    return [...found].map(([word, ratio]) => `${ratio} ${word}`);
  });
