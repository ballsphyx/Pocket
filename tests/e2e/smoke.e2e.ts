import { $, expect } from "@wdio/globals";
import { pocketName } from "./support/screen";

describe("Pocket", () => {
  it("opens on the home page and shows its name", async () => {
    await expect($("h1")).toHaveText("Home");
    await expect(pocketName()).toHaveText("Pocket");
  });
});
