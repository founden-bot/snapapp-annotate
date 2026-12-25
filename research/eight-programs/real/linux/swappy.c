#include <cairo.h>
#include <glib.h>
#include <math.h>
#include <stdint.h>
#include <string.h>
#include "algebra.h"
#include "swappy_part.h"
int swappy_cover(unsigned char *pixels, int width, int height, int stride, double scale, double x, double y, double w, double h, unsigned char *to, int to_stride) {
  cairo_surface_t *s = cairo_image_surface_create_for_data(pixels, CAIRO_FORMAT_RGB24, width, height, stride);
  cairo_surface_set_device_scale(s, scale, scale);
  cairo_surface_t *b = blur_surface(s, x, y, w, h);
  if (!b || cairo_surface_status(b)) return 1;
  cairo_surface_flush(b);
  int rows = cairo_image_surface_get_height(b), from = cairo_image_surface_get_stride(b), cols = cairo_image_surface_get_width(b);
  if (cols != (int)(w * scale) || rows != (int)(h * scale)) return 2;
  for (int i = 0; i < rows; i++) memcpy(to + i * to_stride, cairo_image_surface_get_data(b) + i * from, cols * 4);
  return 0;
}
