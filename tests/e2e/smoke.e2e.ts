import { $, expect } from "@wdio/globals";

describe("Pocket", () => {
  it("opens and shows its heading", async () => {
    await expect($("h1")).toHaveText("Pocket");
  });
});
