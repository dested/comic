export { lettering, type Lettering } from './font';
export { comicSize, renderComic, rowBoxes, COMIC_WIDTH, MAX_AREA, type Rendered } from './render';
export { POSES, HAIR, HATS, HELD, type PoseName, type Hair, type Hat, type Held, type Look } from './figure';
export * from './schema';
export { comicSystemPrompt, comicUserPrompt, comicFixPrompt, comicJsonSchema } from './prompt';
export { downscale, encodePng, type Crop } from './png';
export { demo, DEMOS, crampedWarnings, EXAMPLE, KITE, SKETCHED, type DemoName } from './demos';
