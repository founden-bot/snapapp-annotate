/** The editor's icons, drawn for it: strokes on a 24 by 24 field. A path that starts with "!" is filled. */
const ICONS = {
  select: "M5 3.5l13.5 7.6-5.9 1.7-2.9 5.6z",
  arrow: "M5 19L18 6M9.5 5.5H18.5V14.5",
  line: "M5 19L19 5",
  box: "M6 5h12a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 18 19H6a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 6 5z",
  ellipse: "M12 5.5c5 0 8.5 2.9 8.5 6.5s-3.5 6.5-8.5 6.5-8.5-2.9-8.5-6.5 3.5-6.5 8.5-6.5z",
  pen: "M4.5 19.5l1-4.2L16.6 4.2a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.7 18.5zM14.5 6.3l3.2 3.2",
  highlight: "M9 14.5L6.5 12 15 3.8l5.2 5.2L12 17.5l-2.5-2.5M9 14.5l-3.5 3.5h5l1.5-1.5M4 21h16",
  text: "M5 7.5V5h14v2.5M12 5v14M9 19h6",
  step: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM10.3 9.2L12.6 8v8",
  redact: "M4 6.5h16M4 17.5h9|!M4 9.8h16v4.4H4z",
  spotlight: "M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  crop: "M7 2.5V17h14.5M2.5 7H17v14.5",
  rotate: "M19.2 9A7.6 7.6 0 1 0 19.6 14M19.6 4.6V9.2H15",
  flip: "M12 3.5v2.4M12 9v2.4M12 14.4v2.4M12 19.4v1.1M9 6.5L3.5 17.5H9zM15 6.5L20.5 17.5H15z",
  undo: "M8.5 5L4.5 9l4 4M4.5 9H14a5.5 5.5 0 0 1 0 11h-3",
  redo: "M15.5 5l4 4-4 4M19.5 9H10a5.5 5.5 0 0 0 0 11h3",
  remove: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 10.5v5.5M14 10.5v5.5",
  duplicate: "M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9",
  filled: "!M6 5h12a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 18 19H6a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 6 5z",
  solid: "!M4 7h16v10H4z",
  mosaic: "!M4 7h4v5H4zM12 7h4v5h-4zM8 12h4v5H8zM16 12h4v5h-4z|M4 7h16v10H4z",
  blur: "M4 8.5c2.7-1.5 5.3 1.5 8 0s5.3 1.5 8 0M4 12c2.7-1.5 5.3 1.5 8 0s5.3 1.5 8 0M4 15.5c2.7-1.5 5.3 1.5 8 0s5.3 1.5 8 0",
  zoomIn: "M12 5.5v13M5.5 12h13",
  zoomOut: "M5.5 12h13",
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of ICONS[name].split("|")) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d.replace("!", ""));
    if (d.startsWith("!")) path.setAttribute("class", "solid");
    svg.append(path);
  }
  return svg;
}
