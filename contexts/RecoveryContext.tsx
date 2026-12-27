import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/** How long a password reset may sit unfinished before it is abandoned. */
const RECOVERY_WINDOW_MS = 15 * 60 * 1000;

interface RecoveryContextValue {
  /** True between following a recovery link and saving the new password. */
  isRecovering: boolean;
  startRecovery: () => void;
  endRecovery: () => void;
}

// Without a provider nothing is being recovered, so the default is the safe one.
const RecoveryContext = createContext<RecoveryContextValue>({
  isRecovering: false,
  startRecovery: () => {},
  endRecovery: () => {},
});

export const RecoveryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isRecovering, setIsRecovering] = useState(false);
  const startRecovery = useCallback(() => setIsRecovering(true), []);
  const endRecovery = useCallback(() => setIsRecovering(false), []);

  useEffect(() => {
    if (!isRecovering) return;
    const timer = setTimeout(endRecovery, RECOVERY_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [isRecovering, endRecovery]);

  const value = useMemo(
    () => ({ isRecovering, startRecovery, endRecovery }),
    [isRecovering, startRecovery, endRecovery],
  );

  return <RecoveryContext.Provider value={value}>{children}</RecoveryContext.Provider>;
};

export const useRecovery = (): RecoveryContextValue => useContext(RecoveryContext);
