import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../services/apiService", () => ({ askCyberBuddy: vi.fn() }));

import { HISTORY_TURNS, historyFor, locationFor, useBuddyStore } from "../store/buddyStore";
import { changedSlots, isLogLine, previewBlocks, slotLabel } from "../../pages/admin/poolPreview";

describe("Cyber Buddy store", () => {
  beforeEach(() => useBuddyStore.getState().clear());

  it("sends the question, recent history and a known location only", async () => {
    const api = vi.fn().mockResolvedValue({ reply: "Check the sender.", aiGenerated: true });
    await useBuddyStore.getState().ask("  Is this email real?  ", "mail", api);
    expect(api).toHaveBeenCalledWith("Is this email real?", { history: [], location: "mail" });
    await useBuddyStore.getState().ask("And the link?", "city-outside", api);
    expect(api.mock.calls[1][1]).toEqual({
      history: [
        { role: "user", content: "Is this email real?" },
        { role: "assistant", content: "Check the sender." },
      ],
      location: undefined,
    });
    const { messages, pending } = useBuddyStore.getState();
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(messages[1].ai).toBe(true);
    expect(pending).toBe(false);
  });

  it("shows a friendly error and keeps errors out of the history", async () => {
    const api = vi.fn().mockRejectedValue(Object.assign(new Error("Cyber Buddy needs a breather."), { status: 429 }));
    await useBuddyStore.getState().ask("hi", "home", api);
    const last = useBuddyStore.getState().messages.at(-1);
    expect(last).toMatchObject({ role: "assistant", error: true, text: "Cyber Buddy needs a breather." });
    expect(historyFor(useBuddyStore.getState().messages)).toEqual([{ role: "user", content: "hi" }]);
  });

  it("ignores empty questions and questions while one is pending", async () => {
    const api = vi.fn().mockResolvedValue({ reply: "ok", aiGenerated: true });
    await useBuddyStore.getState().ask("   ", "home", api);
    useBuddyStore.setState({ pending: true });
    await useBuddyStore.getState().ask("hello", "home", api);
    expect(api).not.toHaveBeenCalled();
  });

  it("history is capped to the last few turns", () => {
    const messages = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: `m${i}` }));
    expect(historyFor(messages)).toHaveLength(HISTORY_TURNS);
    expect(historyFor(messages).at(-1).content).toBe("m19");
  });

  it("only real location ids leave the browser", () => {
    expect(locationFor("plant")).toBe("plant");
    expect(locationFor("anything")).toBeUndefined();
  });
});

describe("variant pool preview helpers", () => {
  it("lists changed slots and labels them", () => {
    expect(changedSlots({ a: "1", fromName: "x" }, { a: "1", fromName: "y" })).toEqual(["fromName"]);
    expect(slotLabel("fromName")).toBe("from name");
    expect(slotLabel("log_3")).toBe("log 3");
    expect(isLogLine("09:01|WARN|vpn|ali|login failed")).toBe(true);
    expect(isLogLine("plain")).toBe(false);
  });

  it("builds the player's view of a decision with a phone notification", () => {
    const blocks = previewBlocks({
      story: "A text arrives.",
      staging: { staging: { app: "messages", from: "SwiftPost PK", preview: "Pay Rs 149" } },
      defence: { type: "D", prompt: "What do you do?", options: [{ id: "a", text: "Tap the link" }] },
    });
    expect(blocks.map((b) => b.kind)).toEqual(["notification", "story", "prompt", "list"]);
    expect(blocks[3].items).toEqual(["Tap the link"]);
  });

  it("shows log hunts as columns and talks as dialogue", () => {
    const hunt = previewBlocks({
      defence: { type: "M", gameId: "red-flag-hunt", hunt: { kind: "logs", header: { app: "SIEM" }, segments: [{ id: "s1", text: "a|b|c|d|e" }] } },
    });
    expect(hunt[0]).toMatchObject({ kind: "segments", title: "SIEM", mono: true, items: ["a · b · c · d · e"] });
    const talk = previewBlocks({
      defence: { type: "T", caller: { name: "Kamran" }, node: { speaker: "", text: "Hello", choices: [{ id: "c", text: "Hang up" }] } },
    });
    expect(talk[0]).toEqual({ kind: "dialogue", title: "Kamran", text: "Hello" });
  });

  it("previews nothing for a missing payload", () => {
    expect(previewBlocks(null)).toEqual([]);
  });
});
