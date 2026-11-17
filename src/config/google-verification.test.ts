import { describe, expect, it } from "vitest";
import { env } from "./env";

describe("verificação do Google Search Console", () => {
  it("o token do LegisPro vai para o <meta name=google-site-verification>", () => {
    expect(env.GOOGLE_SITE_VERIFICATION).toBe(
      "XZ5swTY5zEFhBwJ_NXXmnCZ5VfrsM6bZTUaOO03gd6Q",
    );
  });
});
