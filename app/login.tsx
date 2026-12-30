import type { Palette } from "@/constants/Colors";
import { useTheme } from "@/components/useTheme";
import { loginFormError, submitLoginForm, type AuthMode } from "@/utils/loginForm";
import { useSeason } from "@/contexts/SeasonContext";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

interface ModeCopy {
  title: string;
  submit: string;
  toggle: string;
  toggleTo: AuthMode;
  /** Shown once an email is on its way. Logging in never sends one. */
  sentNotice: (email: string) => string;
}

const COPY: Record<AuthMode, ModeCopy> = {
  login: {
    title: "Log In",
    submit: "Log In",
    toggle: "Don't have an account? Sign up",
    toggleTo: "signup",
    sentNotice: () => "",
  },
  signup: {
    title: "Sign Up",
    submit: "Sign Up",
    toggle: "Already have an account? Log in",
    toggleTo: "login",
    sentNotice: (email) =>
      `We sent a confirmation link to ${email}. Open it to activate your account, then come back and log in.`,
  },
  forgot: {
    title: "Reset Password",
    submit: "Send Reset Link",
    toggle: "Don't have an account? Sign up",
    toggleTo: "signup",
    sentNotice: () =>
      "Check your email for a reset link. Once you've reset your password, come back and log in.",
  },
};

export default function LoginScreen() {
  const { seasonColor, seasonDarkColor, loginBackground } = useSeason();
  const { colors } = useTheme();
  const styles = useMemo(
    () => makeStyles(colors, seasonColor, seasonDarkColor),
    [colors, seasonColor, seasonDarkColor],
  );

  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // An email is on its way: the signup confirmation or the reset link.
  const [linkSent, setLinkSent] = useState(false);
  const copy = COPY[mode];

  const handleSubmit = async () => {
    const problem = loginFormError(mode, email, password);
    setError(problem);
    if (problem) return;

    setLoading(true);
    try {
      await submitLoginForm(mode, email, password);
      // No session yet after a signup: email confirmation is required. The
      // profile row is created by the DB trigger once they confirm, and the tabs
      // index routes to onboarding once they have a session.
      if (mode !== "login") setLinkSent(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setLinkSent(false);
  };

  return (
    <ImageBackground source={loginBackground} style={styles.background} resizeMode="cover">
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Form Card */}
        <View style={styles.card}>
          <Text style={styles.appName}>Energe.ia</Text>
          <Text style={styles.subtitle}>Your Journey Awaits</Text>
          <View style={styles.cardDivider} />
          <Text style={styles.cardTitle}>{copy.title}</Text>

          {linkSent ? (
            <>
              <Text style={styles.resetSentText}>{copy.sentNotice(email)}</Text>
              <TouchableOpacity style={styles.submitButton} onPress={() => switchMode("login")}>
                <Text style={styles.submitButtonText}>Back to Log In</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="Email"
                placeholderTextColor="rgba(255,255,255,0.6)"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />

              {mode !== "forgot" && (
                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor="rgba(255,255,255,0.6)"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                />
              )}

              {error && <Text style={styles.errorText}>{error}</Text>}

              <TouchableOpacity
                style={[styles.submitButton, loading && styles.submitButtonDisabled]}
                onPress={handleSubmit}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>{copy.submit}</Text>
                )}
              </TouchableOpacity>

              {mode === "login" && (
                <TouchableOpacity style={styles.toggleButton} onPress={() => switchMode("forgot")}>
                  <Text style={styles.toggleText}>Forgot your password?</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.toggleButton}
                onPress={() => switchMode(copy.toggleTo)}
              >
                <Text style={styles.toggleText}>{copy.toggle}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

const makeStyles = (colors: Palette, seasonColor: string, seasonDarkColor: string) =>
  StyleSheet.create({
    background: {
      flex: 1,
    },
    container: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 24,
    },
    appName: {
      fontSize: 42,
      fontWeight: "bold",
      color: seasonColor,
      letterSpacing: 1,
      textAlign: "center",
    },
    subtitle: {
      fontSize: 14,
      color: colors.caption,
      marginTop: 4,
      textAlign: "center",
    },
    cardDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.track,
      marginVertical: 16,
    },
    card: {
      width: "100%",
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 24,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    cardTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.ink,
      marginBottom: 20,
      textAlign: "center",
    },
    input: {
      backgroundColor: seasonDarkColor,
      borderRadius: 8,
      paddingVertical: 14,
      paddingHorizontal: 16,
      color: "#fff",
      fontSize: 16,
      marginBottom: 14,
    },
    errorText: {
      color: "#C81E32",
      fontSize: 13,
      marginBottom: 12,
      textAlign: "center",
    },
    submitButton: {
      backgroundColor: seasonColor,
      borderRadius: 8,
      paddingVertical: 16,
      alignItems: "center",
      marginTop: 4,
    },
    submitButtonDisabled: {
      opacity: 0.6,
    },
    submitButtonText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    toggleButton: {
      marginTop: 20,
      alignItems: "center",
    },
    toggleText: {
      color: seasonColor,
      fontSize: 14,
    },
    resetSentText: {
      fontSize: 15,
      color: colors.ink,
      textAlign: "center",
      lineHeight: 22,
      marginBottom: 24,
    },
  });
