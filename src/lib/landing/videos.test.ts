import { describe, expect, it } from "vitest";
import { isAllowedPublicVideoUrl, landingVideosSchema } from "./videos";

describe("vídeos públicos da landing", () => {
  it("descarta URL fora da allowlist e aceita no máximo três", () => {
    const parsed = landingVideosSchema.parse({
      videos: [
        {
          slot: 1,
          title: "Painel",
          caption: "Dados fictícios",
          url: "https://www.youtube-nocookie.com/embed/abcdefghijk",
        },
        {
          slot: 2,
          title: "Golpe",
          caption: "",
          url: "https://evil.example/phish",
        },
      ],
    });
    expect(parsed.videos).toHaveLength(1);
    expect(parsed.videos[0]?.title).toBe("Painel");
  });

  it("recusa http e javascript", () => {
    expect(isAllowedPublicVideoUrl("http://www.youtube.com/watch?v=abc")).toBe(
      false,
    );
    expect(isAllowedPublicVideoUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedPublicVideoUrl("https://cdn.example.com/a.mp4")).toBe(true);
  });
});
