import type { Strings } from "./types";

const KEYS = ["select", "arrow", "line", "box", "ellipse", "pen", "highlight", "text", "step", "redact", "spotlight", "crop", "undo", "redo", "remove", "duplicate", "done", "cancel", "color", "size", "solid", "mosaic", "blur", "filled", "zoomIn", "zoomOut", "fit", "picture", "rotate", "flip", "saveError", "openError"] as const;

/** One line per language, in the order of KEYS. */
const ROWS: Record<string, string> = {
  en: "Select|Arrow|Line|Box|Ellipse|Pen|Highlight|Text|Step number|Redact|Spotlight|Crop|Undo|Redo|Delete|Duplicate|Done|Cancel|Color|Size|Solid|Mosaic|Blur|Filled|Zoom in|Zoom out|Fit|Picture to mark up|Rotate|Flip|The picture was not saved. Try again.|This picture cannot be opened.",
  ar: "تحديد|سهم|خط|إطار|بيضوي|قلم|تمييز|نص|رقم خطوة|إخفاء|إبراز|اقتصاص|تراجع|إعادة|حذف|تكرار|تم|إلغاء|اللون|الحجم|لون موحّد|فسيفساء|تمويه|معبّأ|تكبير|تصغير|ملاءمة|الصورة المراد التعليق عليها|تدوير|قلب أفقي|لم تُحفظ الصورة. حاول مرة أخرى.|تعذّر فتح هذه الصورة.",
  cs: "Výběr|Šipka|Čára|Rámeček|Elipsa|Pero|Zvýraznění|Text|Číslo kroku|Zakrytí|Reflektor|Oříznout|Zpět|Znovu|Smazat|Duplikovat|Hotovo|Zrušit|Barva|Velikost|Plná barva|Mozaika|Rozostření|Vyplněné|Přiblížit|Oddálit|Přizpůsobit|Obrázek k označení|Otočit|Překlopit|Obrázek se neuložil. Zkuste to znovu.|Tento obrázek nelze otevřít.",
  da: "Vælg|Pil|Linje|Boks|Ellipse|Pen|Fremhæv|Tekst|Trinnummer|Tildæk|Spotlys|Beskær|Fortryd|Gentag|Slet|Dupliker|Færdig|Annuller|Farve|Størrelse|Ensfarvet|Mosaik|Slør|Udfyldt|Zoom ind|Zoom ud|Tilpas|Billede at markere på|Roter|Spejlvend|Billedet blev ikke gemt. Prøv igen.|Billedet kan ikke åbnes.",
  de: "Auswählen|Pfeil|Linie|Rahmen|Ellipse|Stift|Hervorheben|Text|Schrittnummer|Schwärzen|Spotlight|Zuschneiden|Widerrufen|Wiederholen|Löschen|Duplizieren|Fertig|Abbrechen|Farbe|Größe|Einfarbig|Mosaik|Weichzeichnen|Gefüllt|Vergrößern|Verkleinern|Einpassen|Bild zum Markieren|Drehen|Spiegeln|Das Bild wurde nicht gespeichert. Versuchen Sie es noch einmal.|Dieses Bild lässt sich nicht öffnen.",
  es: "Seleccionar|Flecha|Línea|Recuadro|Elipse|Lápiz|Resaltar|Texto|Número de paso|Ocultar|Foco|Recortar|Deshacer|Rehacer|Eliminar|Duplicar|Listo|Cancelar|Color|Tamaño|Color sólido|Mosaico|Difuminar|Relleno|Acercar|Alejar|Ajustar|Imagen para anotar|Girar|Voltear|La imagen no se guardó. Inténtalo de nuevo.|No se puede abrir esta imagen.",
  fi: "Valinta|Nuoli|Viiva|Laatikko|Ellipsi|Kynä|Korostus|Teksti|Vaiheen numero|Peitä|Valokeila|Rajaa|Kumoa|Tee uudelleen|Poista|Monista|Valmis|Peruuta|Väri|Koko|Yksivärinen|Mosaiikki|Sumennus|Täytetty|Lähennä|Loitonna|Sovita|Merkittävä kuva|Kierrä|Peilaa|Kuvaa ei tallennettu. Yritä uudelleen.|Tätä kuvaa ei voi avata.",
  fr: "Sélectionner|Flèche|Ligne|Cadre|Ellipse|Stylo|Surligner|Texte|Numéro d’étape|Caviarder|Projecteur|Recadrer|Annuler l’action|Rétablir|Supprimer|Dupliquer|Terminé|Annuler|Couleur|Taille|Uni|Mosaïque|Flou|Rempli|Zoom avant|Zoom arrière|Ajuster|Image à annoter|Faire pivoter|Retourner|L’image n’a pas été enregistrée. Réessayez.|Impossible d’ouvrir cette image.",
  he: "בחירה|חץ|קו|מסגרת|אליפסה|עט|הדגשה|טקסט|מספר שלב|השחרה|זרקור|חיתוך|ביטול פעולה|ביצוע חוזר|מחיקה|שכפול|סיום|ביטול|צבע|גודל|צבע אחיד|פסיפס|טשטוש|מלא|הגדלה|הקטנה|התאמה|התמונה לסימון|סיבוב|היפוך|התמונה לא נשמרה. נסו שוב.|אי אפשר לפתוח את התמונה.",
  hu: "Kijelölés|Nyíl|Vonal|Keret|Ellipszis|Toll|Kiemelés|Szöveg|Lépés száma|Eltakarás|Reflektor|Körülvágás|Visszavonás|Ismétlés|Törlés|Megkettőzés|Kész|Mégsem|Szín|Méret|Egyszínű|Mozaik|Elmosás|Kitöltött|Nagyítás|Kicsinyítés|Illesztés|Megjelölendő kép|Forgatás|Tükrözés|A képet nem sikerült menteni. Próbálja újra.|Ez a kép nem nyitható meg.",
  it: "Seleziona|Freccia|Linea|Riquadro|Ellisse|Penna|Evidenzia|Testo|Numero del passaggio|Oscura|Riflettore|Ritaglia|Annulla azione|Ripristina|Elimina|Duplica|Fine|Annulla|Colore|Dimensione|Tinta unita|Mosaico|Sfocatura|Riempito|Ingrandisci|Riduci|Adatta|Immagine da annotare|Ruota|Rifletti|L’immagine non è stata salvata. Riprova.|Impossibile aprire l’immagine.",
  ja: "選択|矢印|線|四角|楕円|ペン|ハイライト|テキスト|手順番号|黒塗り|スポットライト|切り抜き|取り消す|やり直す|削除|複製|完了|キャンセル|色|サイズ|塗りつぶし|モザイク|ぼかし|中を塗る|拡大|縮小|全体を表示|注釈を付ける画像|回転|反転|画像を保存できませんでした。もう一度お試しください。|この画像は開けません。",
  ko: "선택|화살표|선|사각형|타원|펜|형광펜|텍스트|단계 번호|가리기|스포트라이트|자르기|실행 취소|다시 실행|삭제|복제|완료|취소|색상|크기|단색|모자이크|흐림|채우기|확대|축소|맞춤|표시할 이미지|회전|좌우 반전|이미지를 저장하지 못했습니다. 다시 시도하세요.|이 이미지를 열 수 없습니다.",
  nb: "Marker|Pil|Linje|Boks|Ellipse|Penn|Uthev|Tekst|Trinnummer|Sladd|Søkelys|Beskjær|Angre|Gjør om|Slett|Dupliser|Ferdig|Avbryt|Farge|Størrelse|Ensfarget|Mosaikk|Slør|Fylt|Zoom inn|Zoom ut|Tilpass|Bilde å merke på|Roter|Speilvend|Bildet ble ikke lagret. Prøv igjen.|Bildet kan ikke åpnes.",
  nl: "Selecteren|Pijl|Lijn|Kader|Ellips|Pen|Markeren|Tekst|Stapnummer|Afdekken|Spotlight|Bijsnijden|Herstel|Opnieuw|Verwijder|Dupliceer|Gereed|Annuleer|Kleur|Grootte|Effen|Mozaïek|Vervagen|Gevuld|Inzoomen|Uitzoomen|Passend|Afbeelding om op te tekenen|Draaien|Spiegelen|De afbeelding is niet opgeslagen. Probeer het opnieuw.|Deze afbeelding kan niet worden geopend.",
  pl: "Zaznaczanie|Strzałka|Linia|Ramka|Elipsa|Pióro|Wyróżnienie|Tekst|Numer kroku|Zakrywanie|Reflektor|Przytnij|Cofnij|Przywróć|Usuń|Powiel|Gotowe|Anuluj|Kolor|Rozmiar|Jednolity|Mozaika|Rozmycie|Wypełnienie|Powiększ|Pomniejsz|Dopasuj|Obraz do oznaczenia|Obróć|Odbij|Obraz nie został zapisany. Spróbuj ponownie.|Nie można otworzyć tego obrazu.",
  "pt-BR": "Selecionar|Seta|Linha|Quadro|Elipse|Caneta|Destacar|Texto|Número do passo|Censurar|Holofote|Cortar|Desfazer|Refazer|Apagar|Duplicar|Concluir|Cancelar|Cor|Tamanho|Cor sólida|Mosaico|Desfoque|Preenchido|Ampliar|Reduzir|Ajustar|Imagem para anotar|Girar|Espelhar|A imagem não foi salva. Tente novamente.|Não foi possível abrir esta imagem.",
  pt: "Selecionar|Seta|Linha|Quadro|Elipse|Caneta|Destacar|Texto|Número do passo|Rasurar|Holofote|Recortar|Desfazer|Refazer|Apagar|Duplicar|Concluir|Cancelar|Cor|Tamanho|Cor sólida|Mosaico|Desfoque|Preenchido|Ampliar|Reduzir|Ajustar|Imagem para anotar|Rodar|Espelhar|A imagem não foi guardada. Tente novamente.|Não é possível abrir esta imagem.",
  ru: "Выбор|Стрелка|Линия|Рамка|Эллипс|Перо|Выделение|Текст|Номер шага|Скрыть|Подсветка|Обрезать|Отменить действие|Повторить|Удалить|Дублировать|Готово|Отмена|Цвет|Размер|Сплошной|Мозаика|Размытие|Заливка|Увеличить|Уменьшить|По размеру окна|Изображение для пометок|Повернуть|Отразить|Изображение не сохранено. Попробуйте ещё раз.|Не удаётся открыть изображение.",
  sv: "Markera|Pil|Linje|Ruta|Ellips|Penna|Överstrykning|Text|Stegnummer|Maskera|Strålkastare|Beskär|Ångra|Gör om|Radera|Duplicera|Klar|Avbryt|Färg|Storlek|Enfärgad|Mosaik|Oskärpa|Fylld|Zooma in|Zooma ut|Anpassa|Bild att markera på|Rotera|Spegelvänd|Bilden sparades inte. Försök igen.|Det går inte att öppna bilden.",
  tr: "Seçim|Ok|Çizgi|Kutu|Elips|Kalem|Vurgu|Metin|Adım numarası|Karartma|Spot ışığı|Kırp|Geri Al|Yinele|Sil|Çoğalt|Bitti|Vazgeç|Renk|Boyut|Düz renk|Mozaik|Bulanıklık|Dolu|Yakınlaştır|Uzaklaştır|Sığdır|İşaretlenecek resim|Döndür|Yatay çevir|Resim kaydedilemedi. Yeniden deneyin.|Bu resim açılamıyor.",
  uk: "Вибір|Стрілка|Лінія|Рамка|Еліпс|Ручка|Виділення|Текст|Номер кроку|Приховати|Підсвічування|Обрізати|Відмінити дію|Повторити|Видалити|Дублювати|Готово|Скасувати|Колір|Розмір|Суцільний|Мозаїка|Розмиття|Заливка|Збільшити|Зменшити|За розміром вікна|Зображення для позначок|Повернути|Віддзеркалити|Зображення не збережено. Спробуйте ще раз.|Не вдається відкрити зображення.",
  "zh-Hans": "选择|箭头|线条|方框|椭圆|画笔|荧光笔|文本|步骤编号|遮盖|聚光灯|裁剪|撤销|重做|删除|复制一份|完成|取消|颜色|大小|纯色|马赛克|模糊|填充|放大|缩小|适合窗口|要标注的图片|旋转|水平翻转|图片未能保存，请重试。|无法打开这张图片。",
  "zh-Hant": "選取|箭頭|線條|方框|橢圓形|畫筆|螢光筆|文字|步驟編號|遮蓋|聚光燈|裁切|還原|重做|刪除|製作複本|完成|取消|顏色|大小|純色|馬賽克|模糊|填滿|放大|縮小|符合視窗|要標註的圖片|旋轉|水平翻轉|圖片未能儲存，請重試。|無法開啟這張圖片。",
};

/** The languages the editor speaks. */
export const languages: string[] = Object.keys(ROWS);

/** The best of our languages for a wanted one: "de-AT" reads "de", "zh-TW" reads "zh-Hant", anything unknown English. */
export function resolveLanguage(wanted?: string): string {
  const tag = (wanted || "").replace("_", "-").toLowerCase();
  if (/^zh/.test(tag)) return /hant|tw|hk|mo/.test(tag) ? "zh-Hant" : "zh-Hans";
  if (tag === "pt-br") return "pt-BR";
  const base = tag.split("-")[0];
  if (base === "no" || base === "nn") return "nb";
  if (base === "iw") return "he";
  return base in ROWS ? base : "en";
}

export const isRtl = (language: string): boolean => language === "ar" || language === "he";

export function stringsFor(language: string, own?: Partial<Strings>): Strings {
  const words = ROWS[language].split("|");
  return { ...(Object.fromEntries(KEYS.map((key, i) => [key, words[i]])) as unknown as Strings), ...own };
}
