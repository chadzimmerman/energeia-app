import React from "react";
import { Image, type ImageSourcePropType, type ImageStyle } from "react-native";
import BgColorSwatch from "@/components/BgColorSwatch";

interface PicturedItem {
  display_slot: string | null;
  image_path: string | null;
  imageSource: ImageSourcePropType;
}

/** An item's art. Room backgrounds have no sprite, so they show as a swatch. */
const ItemPicture = ({
  item,
  style,
  swatchStyle = style,
}: {
  item: PicturedItem;
  style: ImageStyle;
  swatchStyle?: object;
}) =>
  item.display_slot === "character_background" && item.image_path ? (
    <BgColorSwatch imagePath={item.image_path} style={swatchStyle} />
  ) : (
    <Image source={item.imageSource} style={style} resizeMode="contain" />
  );

export default ItemPicture;
