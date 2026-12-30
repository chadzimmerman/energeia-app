import React from "react";
import { Image } from "react-native";
import { render } from "@testing-library/react-native";
import BgColorSwatch from "../BgColorSwatch";
import ItemPicture from "../ItemPicture";

const item = (display_slot: string | null, image_path: string | null) => ({
  display_slot,
  image_path,
  imageSource: { uri: "sprite.png" },
});

const draw = (pictured: ReturnType<typeof item>) =>
  render(<ItemPicture item={pictured} style={{ width: 10 }} />).UNSAFE_root;

describe("ItemPicture", () => {
  it("draws a room background as a swatch, which has no sprite", () => {
    const root = draw(item("character_background", "bg-grey"));
    expect(root.findByType(BgColorSwatch).props.imagePath).toBe("bg-grey");
    expect(root.findAllByType(Image)).toHaveLength(0);
  });

  it.each([
    ["weapon", "sword"],
    ["character_background", null],
  ])("draws a sprite for slot %s with path %s", (slot, path) => {
    const root = draw(item(slot, path));
    expect(root.findByType(Image).props.source).toEqual({ uri: "sprite.png" });
  });
});
