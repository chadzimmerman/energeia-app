import { supabase } from "@/utils/supabase";
import { installSupabaseMock } from "@/test/supabaseMock";
import { loginFormError, submitLoginForm } from "../loginForm";
import { changePassword } from "../changePassword";

const auth = supabase.auth as unknown as Record<string, jest.Mock>;
const CALLBACK = "energeiaapp://auth/callback";

beforeEach(() => {
  installSupabaseMock();
  for (const method of ["signInWithPassword", "signUp", "resetPasswordForEmail", "updateUser"]) {
    auth[method] = jest.fn(async () => ({ error: null }));
  }
});

describe("loginFormError", () => {
  it("needs only an email to send a reset link", () => {
    expect(loginFormError("forgot", "a@b.c", "")).toBeNull();
    expect(loginFormError("forgot", "", "")).toBe("Please enter your email address.");
  });

  it.each(["login", "signup"] as const)("needs both fields to %s", (mode) => {
    const missing = "Please enter your email and password.";
    expect(loginFormError(mode, "", "longenough")).toBe(missing);
    expect(loginFormError(mode, "a@b.c", "")).toBe(missing);
    expect(loginFormError(mode, "a@b.c", "longenough")).toBeNull();
  });

  // An account made under an older, shorter minimum still has to get in.
  it("applies the password floor to a signup but never to a login", () => {
    expect(loginFormError("signup", "a@b.c", "short")).toMatch(/at least 8/);
    expect(loginFormError("login", "a@b.c", "short")).toBeNull();
  });
});

describe("submitLoginForm", () => {
  it("logs in", async () => {
    await submitLoginForm("login", "a@b.c", "pw");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "a@b.c", password: "pw" });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("signs up with a link that returns to the app", async () => {
    await submitLoginForm("signup", "a@b.c", "pw");
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "a@b.c",
      password: "pw",
      options: { emailRedirectTo: CALLBACK },
    });
  });

  it("sends a reset link that returns to the app", async () => {
    await submitLoginForm("forgot", "a@b.c", "");
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.c", { redirectTo: CALLBACK });
  });

  it("throws what Supabase answers with", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: new Error("Invalid login") });
    await expect(submitLoginForm("login", "a@b.c", "pw")).rejects.toThrow("Invalid login");
  });
});

describe("changePassword", () => {
  const signedIn = (user: object | null) => {
    auth.getSession = jest.fn(async () => ({ data: { session: user && { user } } }));
  };

  beforeEach(() => signedIn({ email: "a@b.c" }));

  it("proves the current password, then sets the new one", async () => {
    await expect(changePassword("old", "new")).resolves.toBe(true);
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "a@b.c", password: "old" });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "new" });
  });

  it("changes nothing when the current password is wrong", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: new Error("bad") });
    await expect(changePassword("guess", "new")).resolves.toBe(false);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it.each([[null], [{}]])("refuses without a signed-in email (%p)", async (user) => {
    signedIn(user);
    await expect(changePassword("old", "new")).rejects.toThrow("No session found.");
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("throws when the update is refused", async () => {
    auth.updateUser.mockResolvedValue({ error: new Error("too weak") });
    await expect(changePassword("old", "new")).rejects.toThrow("too weak");
  });
});
