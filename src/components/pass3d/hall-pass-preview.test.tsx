import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HallPassPreview } from "./hall-pass-preview";

vi.mock("./hall-pass-canvas", () => ({
  default: () => <canvas data-testid="hall-pass-3d-canvas" />
}));

describe("HallPassPreview", () => {
  it("mounts the 3D badge canvas while keeping the accessible pass summary", () => {
    render(<HallPassPreview displayCode="A1B2C" now={10_000} />);

    expect(screen.getByTestId("hall-pass-3d-canvas")).toBeTruthy();
    expect(screen.getAllByText("A1B2C").length).toBeGreaterThan(0);
    expect(screen.getAllByText("No pass issued").length).toBeGreaterThan(0);
  });
});
