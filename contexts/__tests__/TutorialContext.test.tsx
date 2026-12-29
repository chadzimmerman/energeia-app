import React from "react";
import { act, renderHook } from "@testing-library/react-native";
import { TutorialProvider, useTutorial } from "../TutorialContext";

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <TutorialProvider>{children}</TutorialProvider>
);

const rect = { x: 10, y: 20, width: 30, height: 40 };

describe("TutorialContext", () => {
  it("starts hidden at the first step", () => {
    const { result } = renderHook(() => useTutorial(), { wrapper });
    expect(result.current.isVisible).toBe(false);
    expect(result.current.stepIndex).toBe(0);
  });

  it("start opens the tutorial for a user, from step one", () => {
    const { result } = renderHook(() => useTutorial(), { wrapper });
    act(() => result.current.setStepIndex(5));
    act(() => result.current.start({ userId: "user-1", playerClass: "monk" }));
    expect(result.current.isVisible).toBe(true);
    expect(result.current.stepIndex).toBe(0);
    expect(result.current.userId).toBe("user-1");
    expect(result.current.playerClass).toBe("monk");
  });

  it("stop hides the tutorial", () => {
    const { result } = renderHook(() => useTutorial(), { wrapper });
    act(() => result.current.start({ userId: "user-1" }));
    act(() => result.current.stop());
    expect(result.current.isVisible).toBe(false);
  });

  it("registers, updates and forgets target rects", () => {
    const { result } = renderHook(() => useTutorial(), { wrapper });
    act(() => result.current.registerRect("habitRow", rect));
    expect(result.current.rects.habitRow).toEqual(rect);

    act(() => result.current.registerRect("habitRow", { ...rect, x: 99 }));
    expect(result.current.rects.habitRow?.x).toBe(99);

    act(() => result.current.registerRect("habitRow", null));
    expect(result.current.rects.habitRow).toBeUndefined();
  });

  it("ignores a repeat of the same rect and a removal of an unknown target", () => {
    const { result } = renderHook(() => useTutorial(), { wrapper });
    act(() => result.current.registerRect("character", rect));
    const before = result.current.rects;

    act(() => result.current.registerRect("character", { ...rect }));
    expect(result.current.rects).toBe(before);

    act(() => result.current.registerRect("statBars", null));
    expect(result.current.rects).toBe(before);
  });

  it("keeps the other targets when one is forgotten", () => {
    const { result } = renderHook(() => useTutorial(), { wrapper });
    act(() => {
      result.current.registerRect("character", rect);
      result.current.registerRect("statBars", rect);
    });
    act(() => result.current.registerRect("character", null));
    expect(Object.keys(result.current.rects)).toEqual(["statBars"]);
  });

  it("is inert outside a provider, so a target can render on its own", () => {
    const { result } = renderHook(() => useTutorial());
    expect(result.current.isVisible).toBe(false);
    expect(() => result.current.registerRect("habitRow", rect)).not.toThrow();
    expect(() => result.current.start({ userId: "x" })).not.toThrow();
    expect(() => result.current.stop()).not.toThrow();
    expect(() => result.current.setStepIndex(2)).not.toThrow();
  });
});
