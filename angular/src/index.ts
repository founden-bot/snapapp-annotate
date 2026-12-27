import { isPlatformBrowser } from "@angular/common";
import { Component, ElementRef, EventEmitter, Injectable, Input, NgZone, Output, PLATFORM_ID, inject, type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges } from "@angular/core";
import { Annotator, annotate, annotateScreen, type AnnotateResult, type AnnotationState, type AnnotatorOptions, type ImageSource } from "snapapp-annotate";

export { canCaptureScreen, imageFrom, pickImage } from "snapapp-annotate";
export type * from "snapapp-annotate";

/** A finger that draws sends a hundred events a second: the editor lives outside Angular's zone, and only what you listen to comes back into it. */
function inside<T extends unknown[], R>(zone: NgZone, call: ((...values: T) => R) | undefined): ((...values: T) => R) | undefined {
  return call && ((...values) => zone.run(() => call(...values)));
}

/**
 * Opens the editor over the whole page.
 * `const result = await inject(ImageMarkup).open(file);` It is null when the user cancels.
 */
@Injectable({ providedIn: "root" })
export class ImageMarkup {
  private readonly zone = inject(NgZone);

  /** Opens a file, a blob, a web address or a picture on the page. */
  open(image: ImageSource, options: AnnotatorOptions = {}): Promise<AnnotateResult | null> {
    return this.here(annotate(image, this.calls(options)));
  }

  /** Lets the user choose a window or tab, and opens a picture of it. Call it from a click. */
  openScreen(options: AnnotatorOptions = {}): Promise<AnnotateResult | null> {
    return this.here(annotateScreen(this.calls(options)));
  }

  private calls(options: AnnotatorOptions): AnnotatorOptions {
    return { ...options, onSave: inside(this.zone, options.onSave), onCancel: inside(this.zone, options.onCancel), onChange: inside(this.zone, options.onChange), onError: inside(this.zone, options.onError) };
  }

  /** The answer arrives inside the zone, so what is done with it is drawn at once. */
  private here<T>(answer: Promise<T>): Promise<T> {
    return new Promise((yes, no) => answer.then((value) => this.zone.run(() => yes(value)), (error) => this.zone.run(() => no(error))));
  }
}

/**
 * The editor in a page of your own. Give it a height.
 * `<image-markup [image]="photo" (saved)="upload($event)" style="height: 600px" />`
 */
@Component({ selector: "image-markup", standalone: true, template: "", styles: ":host { display: block }", exportAs: "imageMarkup" })
export class ImageMarkupComponent implements OnChanges, AfterViewInit, OnDestroy {
  /** The picture to open. A new one replaces it, with nothing drawn on it. */
  @Input() image: ImageSource | null = null;
  /** Every option of the editor. An `onSave` in it may return a promise: the editor waits for it before `saved` is sent. */
  @Input() options: AnnotatorOptions = {};
  @Output() readonly saved = new EventEmitter<AnnotateResult>();
  @Output() readonly cancelled = new EventEmitter<void>();
  @Output() readonly changed = new EventEmitter<AnnotationState>();
  @Output() readonly failed = new EventEmitter<Error>();

  /** The editor itself: `toBlob()`, `getState()`, `undo()`. Null until it is on the page, and on a server. */
  editor: Annotator | null = null;

  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private made = "";

  ngAfterViewInit(): void {
    if (this.browser) this.start(this.options.state);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.editor) return;
    // Other options make the editor anew, with the drawings kept. An object with the same options in it changes nothing.
    if (changes["options"] && this.key() !== this.made) {
      this.start(changes["image"] || !this.image ? null : this.editor.getState());
    } else if (changes["image"] && this.image) {
      const image = this.image;
      this.zone.runOutsideAngular(() => void this.editor?.load(image).catch(() => {}));
    }
  }

  ngOnDestroy(): void {
    this.editor?.destroy();
    this.editor = null;
  }

  private key(): string {
    return JSON.stringify({ ...this.options, state: undefined });
  }

  private start(state?: AnnotationState | null): void {
    this.zone.runOutsideAngular(() => {
      this.editor?.destroy();
      this.made = this.key();
      this.editor = new Annotator(this.host.nativeElement, {
        ...this.options,
        state: null,
        onSave: async (result) => {
          await this.zone.run(() => this.options.onSave?.(result));
          this.zone.run(() => this.saved.emit(result));
        },
        onCancel: () => this.zone.run(() => { this.options.onCancel?.(); this.cancelled.emit(); }),
        onChange: (drawings) => this.zone.run(() => { this.options.onChange?.(drawings); this.changed.emit(drawings); }),
        onError: (error) => this.zone.run(() => { this.options.onError?.(error); this.failed.emit(error); }),
      });
      if (this.image) void this.editor.load(this.image, state ?? undefined).catch(() => {});
    });
  }
}
