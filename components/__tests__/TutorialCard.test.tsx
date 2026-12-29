import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import TutorialCard from "../TutorialCard";

const handlers = () => ({
  onNext: jest.fn(),
  onBack: jest.fn(),
  onSkip: jest.fn(),
});

const renderCard = (props: Partial<React.ComponentProps<typeof TutorialCard>> = {}) => {
  const callbacks = handlers();
  render(
    <TutorialCard
      title="Your Daily Work"
      body="Tap a habit to change it."
      stepIndex={2}
      total={12}
      isFirst={false}
      isLast={false}
      accent="#123456"
      width={320}
      {...callbacks}
      {...props}
    />,
  );
  return callbacks;
};

describe("TutorialCard", () => {
  it("shows the title and body text", () => {
    renderCard();
    expect(screen.getByText("Your Daily Work")).toBeTruthy();
    expect(screen.getByText("Tap a habit to change it.")).toBeTruthy();
  });

  it("draws one progress square per step", () => {
    renderCard({ total: 12, stepIndex: 2 });
    expect(screen.getAllByTestId("tutorial-progress-segment")).toHaveLength(12);
  });

  it("labels the primary button Next, and Begin on the last step", () => {
    renderCard();
    expect(screen.getByLabelText("Next step")).toBeTruthy();
    expect(screen.getByText("Next")).toBeTruthy();
  });

  it("labels the primary button Begin on the last step", () => {
    renderCard({ isLast: true });
    expect(screen.getByLabelText("Begin journey")).toBeTruthy();
    expect(screen.getByText("Begin")).toBeTruthy();
    expect(screen.queryByText("Next")).toBeNull();
  });

  it("calls onNext and onBack from their buttons", () => {
    const { onNext, onBack } = renderCard();
    fireEvent.press(screen.getByLabelText("Next step"));
    fireEvent.press(screen.getByLabelText("Previous step"));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("does not go back from the first step", () => {
    const { onBack } = renderCard({ isFirst: true });
    fireEvent.press(screen.getByLabelText("Previous step"));
    expect(onBack).not.toHaveBeenCalled();
  });

  it("calls onSkip from the Skip button", () => {
    const { onSkip, onNext } = renderCard();
    fireEvent.press(screen.getByLabelText("Skip tutorial"));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onNext).not.toHaveBeenCalled();
  });

  it("reports its layout size", () => {
    const onLayout = jest.fn();
    renderCard({ onLayout });
    fireEvent(screen.getByTestId("tutorial-card"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 210 } },
    });
    expect(onLayout).toHaveBeenCalledTimes(1);
  });
});
