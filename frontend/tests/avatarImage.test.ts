import { resizeAvatar } from "../src/utils/avatarImage";

const createUrl = jest.fn(() => "blob:profile-test");
const revokeUrl = jest.fn();
const originalCreateUrl = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
const originalRevokeUrl = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
let image: HTMLImageElement;
let drawImage: jest.Mock;
let canvasSize: { width: number; height: number } | undefined;

beforeEach((): void => {
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createUrl });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeUrl });
  image = document.createElement("img");
  Object.defineProperty(image, "naturalWidth", { configurable: true, value: 400 });
  Object.defineProperty(image, "naturalHeight", { configurable: true, value: 300 });
  jest.spyOn(globalThis, "Image").mockImplementation(() => image);
  drawImage = jest.fn();
  const context = Object.create(null) as CanvasRenderingContext2D;
  context.drawImage = drawImage;
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
  canvasSize = undefined;
  jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function (this: HTMLCanvasElement): string {
    canvasSize = { width: this.width, height: this.height };
    return "data:image/jpeg;base64,/9j/";
  });
});

afterEach((): void => {
  jest.restoreAllMocks();
  createUrl.mockClear();
  revokeUrl.mockClear();
  if (originalCreateUrl) Object.defineProperty(URL, "createObjectURL", originalCreateUrl);
  else Reflect.deleteProperty(URL, "createObjectURL");
  if (originalRevokeUrl) Object.defineProperty(URL, "revokeObjectURL", originalRevokeUrl);
  else Reflect.deleteProperty(URL, "revokeObjectURL");
});

test("crops a landscape image to a 256-pixel JPEG and releases its object URL", async (): Promise<void> => {
  const result = resizeAvatar(new File(["image"], "photo.png", { type: "image/png" }));
  image.dispatchEvent(new Event("load"));
  await expect(result).resolves.toBe("data:image/jpeg;base64,/9j/");
  expect(drawImage).toHaveBeenCalledWith(image, 50, 0, 300, 300, 0, 0, 256, 256);
  expect(HTMLCanvasElement.prototype.toDataURL).toHaveBeenCalledWith("image/jpeg", 0.85);
  expect(canvasSize).toEqual({ width: 256, height: 256 });
  expect(revokeUrl).toHaveBeenCalledWith("blob:profile-test");
});

test("rejects unsupported and oversized source files before decoding", async (): Promise<void> => {
  await expect(resizeAvatar(new File(["image"], "photo.svg", { type: "image/svg+xml" })))
    .rejects.toThrow("JPEG, PNG, or WebP");
  await expect(resizeAvatar(new File(["a".repeat(10 * 1024 * 1024 + 1)], "photo.jpg", { type: "image/jpeg" })))
    .rejects.toThrow("smaller than 10 MB");
  expect(createUrl).not.toHaveBeenCalled();
});

test("enforces the decoded 150 KiB limit and releases the URL after failure", async (): Promise<void> => {
  jest.mocked(HTMLCanvasElement.prototype.toDataURL)
    .mockReturnValueOnce(`data:image/jpeg;base64,${"A".repeat(204800)}`)
    .mockReturnValueOnce(`data:image/jpeg;base64,${"A".repeat(204802)}==`);
  const valid = resizeAvatar(new File(["image"], "photo.webp", { type: "image/webp" }));
  image.dispatchEvent(new Event("load"));
  await expect(valid).resolves.toMatch(/^data:image\/jpeg;base64,/);
  const oversized = resizeAvatar(new File(["image"], "photo.webp", { type: "image/webp" }));
  image.dispatchEvent(new Event("load"));
  await expect(oversized).rejects.toThrow("resized photo is too large");
  expect(revokeUrl).toHaveBeenCalledTimes(2);
});

test("reports image decoding errors and releases the object URL", async (): Promise<void> => {
  const result = resizeAvatar(new File(["bad"], "photo.jpg", { type: "image/jpeg" }));
  image.dispatchEvent(new Event("error"));
  await expect(result).rejects.toThrow("Could not read this image");
  expect(revokeUrl).toHaveBeenCalledWith("blob:profile-test");
});
