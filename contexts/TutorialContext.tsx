import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { TutorialTargetId } from "@/constants/tutorialTargets";
import type { Rect } from "@/utils/tutorialLayout";

export type TargetRects = Partial<Record<TutorialTargetId, Rect>>;

export interface TutorialStartOptions {
  userId: string;
  playerClass?: string;
}

export interface TutorialContextValue {
  isVisible: boolean;
  stepIndex: number;
  userId: string;
  playerClass?: string;
  /** The latest measured window rect of each mounted target. */
  rects: TargetRects;
  start: (options: TutorialStartOptions) => void;
  stop: () => void;
  setStepIndex: (index: number) => void;
  /** Pass null to forget a target (on unmount). */
  registerRect: (id: TutorialTargetId, rect: Rect | null) => void;
}

// Used when no provider is mounted (for example in component tests that render
// a target on its own). Everything is inert, so targets render as plain Views.
const INACTIVE: TutorialContextValue = {
  isVisible: false,
  stepIndex: 0,
  userId: "",
  rects: {},
  start: () => {},
  stop: () => {},
  setStepIndex: () => {},
  registerRect: () => {},
};

const TutorialContext = createContext<TutorialContextValue>(INACTIVE);

const sameRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

export function TutorialProvider({ children }: { children: React.ReactNode }) {
  const [isVisible, setIsVisible] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [userId, setUserId] = useState("");
  const [playerClass, setPlayerClass] = useState<string | undefined>(undefined);
  const [rects, setRects] = useState<TargetRects>({});

  const start = useCallback((options: TutorialStartOptions) => {
    setUserId(options.userId);
    setPlayerClass(options.playerClass);
    setStepIndex(0);
    setIsVisible(true);
  }, []);

  const stop = useCallback(() => setIsVisible(false), []);

  const registerRect = useCallback((id: TutorialTargetId, rect: Rect | null) => {
    setRects((previous) => {
      const current = previous[id];
      if (!rect) {
        if (!current) return previous;
        const next = { ...previous };
        delete next[id];
        return next;
      }
      if (current && sameRect(current, rect)) return previous;
      return { ...previous, [id]: rect };
    });
  }, []);

  const value = useMemo<TutorialContextValue>(
    () => ({
      isVisible,
      stepIndex,
      userId,
      playerClass,
      rects,
      start,
      stop,
      setStepIndex,
      registerRect,
    }),
    [isVisible, stepIndex, userId, playerClass, rects, start, stop, registerRect],
  );

  return <TutorialContext.Provider value={value}>{children}</TutorialContext.Provider>;
}

export function useTutorial(): TutorialContextValue {
  return useContext(TutorialContext);
}
