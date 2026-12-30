import React from "react";
import { Image } from "react-native";
import { render, screen } from "@testing-library/react-native";
import StableScreen from "@/app/(tabs)/settings/stable";
import { installSupabaseMock, setSession, setTable } from "@/test/supabaseMock";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => ({ push: jest.fn() }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ seasonColor: "#123456" }),
}));

// The real icon loads its font after the test has ended.
jest.mock("@expo/vector-icons/FontAwesome", () => () => null);

const PROJECT_URL = "https://project.supabase.co";
const PUPPY = require("@/assets/sprites/animals/new_animals/puppy.png");
const HEN = require("@/assets/sprites/animals/new_animals/hen.png");
const originalProjectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;

beforeEach(() => {
  installSupabaseMock();
  setSession("user-1");
  process.env.EXPO_PUBLIC_SUPABASE_URL = PROJECT_URL;
});

afterEach(() => {
  if (originalProjectUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  else process.env.EXPO_PUBLIC_SUPABASE_URL = originalProjectUrl;
});

describe("the picture on an animal's card", () => {
  const stored = `${PROJECT_URL}/storage/v1/object/public/animals/fox.png`;

  it.each([
    ["a bundled key", "hen", HEN],
    ["this project's storage", stored, { uri: stored }],
    ["another server", "https://cdn.example.com/fox.png", PUPPY],
    ["a built-in object member", "constructor", PUPPY],
  ])("for %s", async (_name, imagePath, expected) => {
    setTable("profiles", [{ energeia_currency: 5, is_subscriber: false }]);
    setTable("items_master", [
      {
        id: "animal-1",
        name: "Fox",
        base_energeia_cost: 3,
        is_permanent: true,
        image_path: imagePath,
      },
    ]);
    render(<StableScreen />);
    await screen.findByText("Fox");
    // The first picture is the page header; the second is the only card.
    expect(screen.UNSAFE_getAllByType(Image)[1].props.source).toEqual(expected);
  });
});
