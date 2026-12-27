/**
 * Auth links and password recovery, driven through the real root layout.
 *
 * Lives here rather than under app/ because expo-router turns every file in
 * app/ into a route.
 */
import React from "react";
import { Alert } from "react-native";
import * as Linking from "expo-linking";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import RootLayout from "@/app/_layout";
import ResetPasswordScreen from "@/app/reset-password";
import { supabase } from "@/utils/supabase";
import { installSupabaseMock, setSession } from "@/test/supabaseMock";

// A tiny router: replace() really changes the route, so redirect loops and
// screens that fail to leave show up the way they would on a device.
const mockRoute = {
  current: "(tabs)",
  listeners: new Set<() => void>(),
  go(path: string) {
    mockRoute.current = path.replace(/^\//, "");
    mockRoute.listeners.forEach((l) => l());
  },
};
const mockReplace = jest.fn((path: string) => mockRoute.go(path));
const mockRouter = { replace: mockReplace };
const mockNavigationState = { key: "root" };

jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  const useRoute = () =>
    React.useSyncExternalStore(
      (l: () => void) => {
        mockRoute.listeners.add(l);
        return () => mockRoute.listeners.delete(l);
      },
      () => mockRoute.current,
    );
  const Stack = () => {
    const Reset = jest.requireActual("@/app/reset-password").default;
    return useRoute() === "reset-password" ? React.createElement(Reset) : null;
  };
  Stack.Screen = function Screen() {
    return null;
  };
  return {
    Stack,
    ErrorBoundary: () => null,
    useRouter: () => mockRouter,
    useSegments: () => [useRoute()],
    useRootNavigationState: () => mockNavigationState,
  };
});
jest.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("expo-font", () => ({ useFonts: () => [true, null] }));
jest.mock("@expo/vector-icons/FontAwesome", () => ({ __esModule: true, default: { font: {} } }));
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(),
  hideAsync: jest.fn(),
}));
// Linking.parse reads the dev-server host; a release build has none.
jest.mock("expo-constants", () => ({
  __esModule: true,
  ...jest.requireActual("expo-constants"),
  default: { expoConfig: { scheme: "energeiaapp" }, linkingUri: "" },
}));
jest.mock("expo-linking", () => ({
  parse: jest.requireActual("expo-linking").parse,
  getInitialURL: jest.fn(),
  addEventListener: jest.fn(),
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/utils/versionCheck", () => ({ checkMinVersion: jest.fn(async () => true) }));

const CODE = "3f2b8c1e-5d4a-4e6f-9a7b-0c1d2e3f4a5b";
const CALLBACK = "energeiaapp://auth/callback";
const session = { user: { id: "user-1" } };

const auth = supabase.auth as unknown as Record<string, jest.Mock>;
let emitAuth: (event: string, session: unknown) => void;
let openLink: (event: { url: string }) => void;

/** What auth-js returns from a code exchange: it announces SIGNED_IN first. */
const exchangeResolves = (redirectType: string | null) =>
  auth.exchangeCodeForSession.mockImplementation(async () => {
    emitAuth("SIGNED_IN", session);
    return { data: { session, user: session.user, redirectType }, error: null };
  });

const start = async ({
  signedIn = false,
  route = "(tabs)",
  initialUrl = null as string | null,
} = {}) => {
  setSession(signedIn ? "user-1" : null);
  mockRoute.current = route;
  (Linking.getInitialURL as jest.Mock).mockResolvedValue(initialUrl);
  render(<RootLayout />);
  await act(async () => {});
};
const follow = (url: string) => act(async () => openLink({ url }));
const emit = (event: string, s: unknown) => act(async () => emitAuth(event, s));
const visit = (path: string) => act(async () => mockRoute.go(path));

const saveNewPassword = async () => {
  fireEvent.changeText(screen.getByPlaceholderText("New password"), "correct horse");
  fireEvent.changeText(screen.getByPlaceholderText("Confirm new password"), "correct horse");
  await act(async () => fireEvent.press(screen.getByText("Save Password")));
};

const cancel = () => act(async () => fireEvent.press(screen.getByText("Cancel and Sign Out")));

/** Signed out, with no recovery left over to catch the next sign-in. */
const expectSignedOut = async () => {
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(mockRoute.current).toBe("login");
  await emit("SIGNED_IN", session);
  expect(mockRoute.current).toBe("(tabs)");
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRoute.listeners.clear();
  installSupabaseMock();
  auth.onAuthStateChange = jest.fn((callback) => {
    emitAuth = callback;
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  });
  auth.exchangeCodeForSession = jest.fn();
  auth.verifyOtp = jest.fn(async () => ({ data: { session }, error: null }));
  auth.signOut = jest.fn(async () => {
    emitAuth("SIGNED_OUT", null);
    return { error: null };
  });
  auth.updateUser = jest.fn(async () => ({ data: {}, error: null }));
  exchangeResolves(null);
  (Linking.addEventListener as jest.Mock).mockImplementation((_type, listener) => {
    openLink = listener;
    return { remove: jest.fn() };
  });
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

afterEach(() => jest.useRealTimers());

describe("auth callback links", () => {
  const hashLink = `${CALLBACK}?token_hash=abc123`;

  it.each(["magiclink", "recovery", "signup", "email_change"])(
    "does not redeem a %s token hash while running",
    async (type) => {
      await start({ signedIn: true });
      await follow(`${hashLink}&type=${type}`);
      expect(auth.verifyOtp).not.toHaveBeenCalled();
      expect(mockRoute.current).toBe("(tabs)");
      expect(Alert.alert).toHaveBeenCalledTimes(1);
    },
  );

  it("does not redeem a token hash on cold start", async () => {
    await start({ initialUrl: `${hashLink}&type=magiclink` });
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(mockRoute.current).toBe("login");
  });

  it.each([
    `energeiaapp://x?y=auth/callback&code=${CODE}`,
    `energeiaapp://other/auth/callback?code=${CODE}`,
    `energeiaapp://auth/callback/extra?code=${CODE}`,
    `https://auth/callback?code=${CODE}`,
  ])("ignores %s", async (url) => {
    await start();
    await follow(url);
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it.each(["code=x", `code=${CODE}0`, "code=", "error=access_denied"])(
    "reports %s without spending the pending request",
    async (query) => {
      await start();
      await follow(`${CALLBACK}?${query}`);
      expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
      expect(Alert.alert).toHaveBeenCalledTimes(1);
    },
  );

  it("signs in from an email confirmation link", async () => {
    await start({ initialUrl: `${CALLBACK}?code=${CODE}` });
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith(CODE);
    expect(mockRoute.current).toBe("(tabs)");
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("reports a code the server rejects", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ data: {}, error: new Error("expired") });
    await start();
    await follow(`${CALLBACK}?code=${CODE}`);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(mockRoute.current).toBe("login");
  });
});

const recoverByLink = async () => {
  exchangeResolves("PASSWORD_RECOVERY");
  await start();
  await follow(`${CALLBACK}?code=${CODE}`);
};
const recoverByColdStart = async () => {
  exchangeResolves("PASSWORD_RECOVERY");
  await start({ initialUrl: `${CALLBACK}?code=${CODE}` });
};
const recoverByEvent = async () => {
  await start();
  await emit("PASSWORD_RECOVERY", session);
};

describe("password recovery", () => {
  it("does not take the link's word for it being a recovery", async () => {
    await start();
    await follow(`${CALLBACK}?code=${CODE}&type=recovery`);
    expect(mockRoute.current).toBe("(tabs)");
  });

  it("sends a signed-in user away from the screen when nothing is being recovered", async () => {
    await start({ signedIn: true, route: "reset-password" });
    expect(mockRoute.current).toBe("(tabs)");
    await visit("reset-password");
    expect(mockRoute.current).toBe("(tabs)");
  });
});

describe.each([
  ["a recovery link", recoverByLink],
  ["a recovery link on cold start", recoverByColdStart],
  ["the recovery event", recoverByEvent],
])("password recovery started by %s", (_name, recover) => {
  it("goes to the new password screen", async () => {
    await recover();
    expect(mockRoute.current).toBe("reset-password");
  });

  it("holds the user on the screen until the password is saved, then lets go", async () => {
    await recover();
    await visit("(tabs)");
    expect(mockRoute.current).toBe("reset-password");

    await saveNewPassword();
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "correct horse" });
    expect(mockRoute.current).toBe("(tabs)");

    await visit("reset-password");
    expect(mockRoute.current).toBe("(tabs)");
  });

  it("stays in recovery when saving fails", async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: new Error("offline") });
    await recover();
    await saveNewPassword();
    expect(screen.getByText("offline")).toBeTruthy();
    expect(mockRoute.current).toBe("reset-password");
  });

  it("ends on sign-out", async () => {
    await recover();
    await emit("SIGNED_OUT", null);
    expect(mockRoute.current).toBe("login");
    await emit("SIGNED_IN", session);
    expect(mockRoute.current).toBe("(tabs)");
  });

  it("signs out on cancel after a failed save", async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: new Error("offline") });
    await recover();
    await saveNewPassword();
    await cancel();
    await expectSignedOut();
  });

  it("signs out on cancel when the server cannot be reached", async () => {
    auth.signOut.mockResolvedValueOnce({ error: new Error("offline") });
    await recover();
    await cancel();
    expect(auth.signOut).toHaveBeenCalledTimes(2);
    await expectSignedOut();
  });

  it("signs out when left unattended", async () => {
    jest.useFakeTimers();
    await recover();
    await act(async () => {
      jest.advanceTimersByTime(14 * 60 * 1000);
    });
    expect(mockRoute.current).toBe("reset-password");
    await act(async () => {
      jest.advanceTimersByTime(60 * 1000);
    });
    await expectSignedOut();
  });
});

describe("reset password screen on its own", () => {
  it("offers no form without a recovery in progress", () => {
    render(<ResetPasswordScreen />);
    expect(screen.queryByText("Save Password")).toBeNull();
  });
});
