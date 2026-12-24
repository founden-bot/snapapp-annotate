import * as kit from "/dist/index.js";
import "/dist/element.js";
window.kit = kit;

/** A screenshot-like picture, drawn here so the test needs no file. `secret` is the line that gets covered. */
window.picture = (secret = "4242 4242 4242 4242", width = 1200, height = 760) => {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d");
  canvas.width = width; canvas.height = height;
  c.scale(width / 1200, height / 760);
  c.fillStyle = "#f4f6fa"; c.fillRect(0, 0, 1200, 760);
  c.fillStyle = "#ffffff"; c.fillRect(0, 0, 1200, 64);
  c.fillStyle = "#1d2733"; c.font = "600 22px Arial"; c.fillText("Northwind Billing", 32, 40);
  c.fillStyle = "#ffffff"; c.fillRect(60, 110, 1080, 560);
  c.fillStyle = "#1d2733"; c.font = "600 34px Arial"; c.fillText("Payment method", 100, 180);
  c.font = "400 24px Arial"; c.fillStyle = "#5b6776"; c.fillText("Card number", 100, 250);
  c.fillStyle = "#1d2733"; c.font = "500 28px Arial"; c.fillText(secret, 100, 292);
  c.fillStyle = "#5b6776"; c.font = "400 24px Arial"; c.fillText("Billing email", 100, 370);
  c.fillStyle = "#1d2733"; c.font = "500 28px Arial"; c.fillText("maria@northwind.example", 100, 412);
  c.fillStyle = "#0075de"; c.fillRect(100, 560, 220, 60);
  c.fillStyle = "#ffffff"; c.font = "600 24px Arial"; c.fillText("Save changes", 135, 598);
  c.fillStyle = "#fde8e8"; c.fillRect(620, 220, 460, 90);
  c.fillStyle = "#b42318"; c.font = "500 24px Arial"; c.fillText("This card was declined.", 650, 273);
  return canvas;
};
/** The pixels of a blob, as { width, height, at(x, y) }. */
window.read = async (blob) => {
  const map = await createImageBitmap(blob), canvas = document.createElement("canvas"), c = canvas.getContext("2d", { willReadFrequently: true });
  canvas.width = map.width; canvas.height = map.height; c.drawImage(map, 0, 0);
  return { width: map.width, height: map.height, area: (x, y, w, h) => [...c.getImageData(x, y, w, h).data] };
};
window.ready = true;
