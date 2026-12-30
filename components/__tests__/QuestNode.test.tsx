import React from "react";
import { Image } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import QuestNode from "../QuestNode";

const quest = {
  id: 1,
  title: "The Dragon",
  intro_text: "It wakes.",
  completion_text: "It sleeps.",
  part_number: 1,
  required_items_count: 10,
  required_item_name: "Beads",
  quest_image: null,
  quest_type: "collection",
  boss_difficulty: null,
};

const progress = (overrides: object = {}) => ({
  id: "progress-1",
  story_id: 1,
  current_count: 4,
  ...overrides,
});

const setup = (overrides: object = {}) => {
  const onToggleExpand = jest.fn();
  const onTogglePause = jest.fn();
  render(
    <QuestNode
      quest={quest}
      progress={progress()}
      isLocked={false}
      isExpanded={false}
      onToggleExpand={onToggleExpand}
      onTogglePause={onTogglePause}
      {...overrides}
    />,
  );
  return { onToggleExpand, onTogglePause };
};

describe("QuestNode", () => {
  it("shows progress, and opens when pressed", () => {
    const { onToggleExpand } = setup();
    expect(screen.getByText("4/10 Beads")).toBeTruthy();
    expect(screen.queryByText("It wakes.")).toBeNull();

    fireEvent.press(screen.getByText("The Dragon"));
    expect(onToggleExpand).toHaveBeenCalledTimes(1);
  });

  it("does not load a quest picture from an unknown host", () => {
    setup({ quest: { ...quest, quest_image: "https://cdn.example.com/dragon.png" } });
    expect(screen.UNSAFE_getByType(Image).props.source).not.toHaveProperty("uri");
  });

  it("hides the progress of a locked part and cannot be opened", () => {
    const { onToggleExpand } = setup({ isLocked: true });
    expect(screen.getByText("??? (Locked)")).toBeTruthy();
    expect(screen.queryByText("4/10 Beads")).toBeNull();

    fireEvent.press(screen.getByText("The Dragon"));
    expect(onToggleExpand).not.toHaveBeenCalled();
  });

  it.each([
    [false, "Pause Quest"],
    [true, "Resume Quest"],
  ])("offers the other state when is_paused is %s", (isPaused, label) => {
    const { onTogglePause } = setup({
      isExpanded: true,
      progress: progress({ is_paused: isPaused }),
    });
    expect(screen.getByText("It wakes.")).toBeTruthy();

    fireEvent.press(screen.getByText(label));
    expect(onTogglePause).toHaveBeenCalledTimes(1);
  });

  it("ends the story of a completed part, with nothing left to pause", () => {
    setup({ isExpanded: true, progress: progress({ is_completed: true }) });
    expect(screen.getByText("It sleeps.")).toBeTruthy();
    expect(screen.getByText("Quest Complete!")).toBeTruthy();
    expect(screen.queryByText("Pause Quest")).toBeNull();
  });
});
