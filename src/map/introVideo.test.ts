import { describe, expect, it } from "vitest";
import { pickIntroVideo } from "./introVideo";

describe("alkuvideo", () => {
  it("valitsee kielen oman version, sitten yhteisen, eikä muita tiedostoja", () => {
    const files = { "../../assets/video/intro.mp4": "fi", "../../assets/video/intro-en.webm": "en", "../../assets/video/introduction.mp4": "x" };
    expect(pickIntroVideo(files, "en")).toBe("en");
    expect(pickIntroVideo(files, "fi")).toBe("fi");
    expect(pickIntroVideo({ "../../assets/video/introduction.mp4": "x" }, "fi")).toBeNull();
    expect(pickIntroVideo({}, "fi")).toBeNull();
  });
});
