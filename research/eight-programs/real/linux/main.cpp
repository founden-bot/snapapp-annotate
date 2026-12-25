// Lets the code of ksnip, Spectacle, Flameshot and Swappy hide the area, with the settings a new user has, and saves what it drew.
#include <QtGui>
#include <algorithm>
#include <array>
#include <cmath>
#include <random>
#include "ImageBlurrer.h"
#include "stackblur.h"
#include "qt_parts.h"
extern "C" int swappy_cover(unsigned char *pixels, int width, int height, int stride, double scale, double x, double y, double w, double h, unsigned char *to, int to_stride);
int main(int argc, char **argv) {
    qputenv("QT_QPA_PLATFORM", "offscreen"); QGuiApplication app(argc, argv); const QString folder = argv[1];
    QFile f(folder + "/areas.json"); if (!f.open(QIODevice::ReadOnly)) return 1; const auto areas = QJsonDocument::fromJson(f.readAll()).object();
    for (auto it = areas.begin(); it != areas.end(); ++it) {
        const auto a = it.value().toObject(); const auto r = a["area"].toArray(); const QRect area(r[0].toInt(), r[1].toInt(), r[2].toInt(), r[3].toInt()); const int k = a["size"].toInt() / 16;
        const QImage picture = QImage(folder + "/in/" + it.key() + ".png").convertToFormat(QImage::Format_RGB32);
        auto save = [&](const char *name, const QImage &image) {
            const QFileInfo to(folder + "/out/" + name + "/" + it.key() + ".png"); QDir().mkpath(to.path());
            if (image.size() != area.size() || !image.convertToFormat(QImage::Format_RGB32).save(to.filePath())) qFatal("%s %s", name, qPrintable(it.key()));
        };
        save("ksnip_pixelate", ksnipPixelate(picture.copy(area), 10));
        save("ksnip_blur", kImageAnnotator::ImageBlurrer().blurred(picture.copy(area), 10, false));
        save("spectacle_pixelate", spectaclePixelate(picture, 0.25, k).copy(area));
        save("spectacle_blur", spectacleBlur(picture.convertToFormat(QImage::Format_ARGB32_Premultiplied), 0.25, k).copy(area));
        for (bool old : {false, true}) {
            QPixmap whole = QPixmap::fromImage(picture); const QPixmap before = whole; QPainter painter(&whole); FlameshotPixelate tool{area}; tool.insecure = old; tool.process(painter, before); painter.end();
            save(old ? "flameshot_old" : "flameshot_pixelate", whole.toImage().copy(area));
        }
        QImage from = picture.copy(), to(area.size(), QImage::Format_RGB32);
        if (swappy_cover(from.bits(), from.width(), from.height(), from.bytesPerLine(), k, area.x() / double(k), area.y() / double(k), area.width() / double(k), area.height() / double(k), to.bits(), to.bytesPerLine())) return 2;
        save("swappy_blur", to);
    }
    printf("Qt %s, spectacle blur and pixelate at 0.25, ksnip at 10, flameshot at 3\n", qVersion());
}
