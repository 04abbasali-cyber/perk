import { describe, it, expect } from "vitest";
import { checkImageUrls, isStoredImageUrl } from "@/lib/storage/logos";
import { getEnv } from "@/lib/env";

describe("design image URLs", () => {
  const ours = `${getEnv().NEXT_PUBLIC_APP_URL}/dev-uploads/drafts/abc/1.png`;

  it("accepts our own uploads and refuses anything else", () => {
    expect(isStoredImageUrl(ours)).toBe(true);
    expect(isStoredImageUrl("https://evil.example/x.png")).toBe(false);
    expect(isStoredImageUrl(`${getEnv().NEXT_PUBLIC_APP_URL}/dev-uploads/../secret.png`)).toBe(false);
  });

  it("names the field with a foreign URL, but lets a shop keep the image it already has", () => {
    expect(checkImageUrls({ logoUrl: ours, coverUrl: null, stampImageUrl: undefined })).toBeNull();
    expect(checkImageUrls({ coverUrl: "https://evil.example/x.jpg" })).toBe("coverUrl");
    expect(checkImageUrls({ logoUrl: "https://old.example/logo.png" }, { logoUrl: "https://old.example/logo.png" })).toBeNull();
  });
});
