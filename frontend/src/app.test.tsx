// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test } from "vitest";
import Study from "./components/Study";
import { fmt } from "./lib/api";
import { AuthProvider } from "./lib/auth";
import Landing from "./pages/Landing";

globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver;
afterEach(cleanup);

test("formats timestamps", () => {
  expect(fmt(65)).toBe("01:05");
  expect(fmt(3661)).toBe("1:01:01");
});

test("landing page shows the headline and actions", () => {
  render(<MemoryRouter><AuthProvider><Landing /></AuthProvider></MemoryRouter>);
  expect(screen.getByText("Your Meetings and Videos, Intelligently Summarized.")).toBeTruthy();
  expect(screen.getByText("Get Started")).toBeTruthy();
  expect(screen.getByText("Watch Demo")).toBeTruthy();
});

test("flashcard flips", () => {
  render(<Study study={{ flashcards: [{ front: "Question side", back: "Answer side" }] }} />);
  fireEvent.click(screen.getByText("Question side"));
  expect(screen.getByText("Answer side")).toBeTruthy();
});
