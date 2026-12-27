import React from "react";
import { act, render } from "@testing-library/react-native";
import ItemsTab from "@/app/(tabs)/items-tab";
import { supabase } from "@/utils/supabase";
import { installSupabaseMock, setSession } from "@/test/supabaseMock";

jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: jest.fn() }),
}));

it("does not create an account when there is no session", async () => {
  installSupabaseMock();
  setSession(null);
  const signInAnonymously = jest.fn(async () => ({ data: { user: { id: "anon" } } }));
  (supabase.auth as unknown as Record<string, jest.Mock>).signInAnonymously = signInAnonymously;

  render(<ItemsTab />);
  await act(async () => {});

  expect(signInAnonymously).not.toHaveBeenCalled();
});
