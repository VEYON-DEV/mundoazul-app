export class LanguageImage {
  readonly #bytes: Uint8Array;
  constructor(readonly mimeType: 'image/jpeg' | 'image/png' | 'image/webp', bytes: Uint8Array) { this.#bytes = bytes; }
  data(): Uint8Array { return this.#bytes; }
  toJSON() { return { mimeType: this.mimeType, omitted: true }; }
}

/** The live step may read the image, while JSON and the journal see only the historical text. */
export class ToolImageResult {
  readonly #image: LanguageImage;
  constructor(image: LanguageImage, readonly text: string, readonly historyText: string) { this.#image = image; }
  image(): LanguageImage { return this.#image; }
  toJSON(): string { return this.historyText; }
}
