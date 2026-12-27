import { dropSession, holdSession, releaseSession } from "@/utils/authStorage";
import { supabase } from "@/utils/supabase";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/** How long a password reset may sit unfinished before it is abandoned. */
const RECOVERY_WINDOW_MS = 15 * 60 * 1000;

interface RecoveryContextValue {
  /** True between following a recovery link and saving the new password. */
  isRecovering: boolean;
  startRecovery: () => void;
  endRecovery: () => void;
  /** Gives up on the reset: signs out without changing the password. */
  abandonRecovery: () => Promise<void>;
}

// Without a provider nothing is being recovered, so the default is the safe one.
const RecoveryContext = createContext<RecoveryContextValue>({
  isRecovering: false,
  startRecovery: () => {},
  endRecovery: () => {},
  abandonRecovery: async () => {},
});

export const RecoveryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isRecovering, setIsRecovering] = useState(false);

  const startRecovery = useCallback(() => {
    setIsRecovering(true);
    void holdSession();
  }, []);

  const endRecovery = useCallback(() => {
    setIsRecovering(false);
    void releaseSession();
  }, []);

  const abandonRecovery = useCallback(async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      // The client keeps the session when the server cannot be reached.
      await dropSession();
      await supabase.auth.signOut({ scope: "local" });
    }
    endRecovery();
  }, [endRecovery]);

  useEffect(() => {
    if (!isRecovering) return;
    const timer = setTimeout(abandonRecovery, RECOVERY_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [isRecovering, abandonRecovery]);

  const value = useMemo(
    () => ({ isRecovering, startRecovery, endRecovery, abandonRecovery }),
    [isRecovering, startRecovery, endRecovery, abandonRecovery],
  );

  return <RecoveryContext.Provider value={value}>{children}</RecoveryContext.Provider>;
};

export const useRecovery = (): RecoveryContextValue => useContext(RecoveryContext);
