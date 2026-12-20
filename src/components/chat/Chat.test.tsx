import { describe, expect, it, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Chat from "./Chat";
import { snackVar } from "../../constants/snack";

const mockCreateMessage = vi.fn();
const mockUpdateMessage = vi.fn();
const mockCountMessages = vi.fn();

let mockMe: { _id: string; username: string } | undefined;
let mockMessages: any[] = [];

vi.mock("../../hooks/useGetChat", () => ({
  useGetChat: () => ({ data: { chat: { _id: "chat-1", name: "General" } } }),
}));

vi.mock("../../hooks/useGetMe", () => ({
  useGetMe: () => ({ data: mockMe ? { me: mockMe } : undefined }),
}));

vi.mock("../../hooks/useCreateMessage", () => ({
  useCreateMessage: () => [mockCreateMessage],
}));

vi.mock("../../hooks/useUpdateMessage", () => ({
  useUpdateMessage: () => [mockUpdateMessage],
}));

vi.mock("../../hooks/useGetMessages", () => ({
  useGetMessages: () => ({
    data: { messages: mockMessages },
    fetchMore: vi.fn(),
  }),
}));

vi.mock("../../hooks/useCountMessages", () => ({
  useCountMessages: () => ({
    messagesCount: mockMessages.length,
    countMessages: mockCountMessages,
  }),
}));

const renderChat = () =>
  render(
    <MemoryRouter initialEntries={["/chats/chat-1"]}>
      <Routes>
        <Route path="/chats/:_id" element={<Chat />} />
      </Routes>
    </MemoryRouter>
  );

describe("Chat message editing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    snackVar(undefined);
    Element.prototype.scrollIntoView = vi.fn();
    mockMe = { _id: "user-a", username: "Alice" };
    mockMessages = [];
  });

  it("shows Edit button only for the current user's messages within 15 minutes", () => {
    const now = Date.now();
    mockMessages = [
      {
        _id: "msg-own-recent",
        chatId: "chat-1",
        content: "My recent message",
        createdAt: new Date(now - 5 * 60 * 1000).toISOString(),
        editedAt: null,
        user: { _id: "user-a", username: "Alice", imageUrl: "" },
      },
      {
        _id: "msg-own-expired",
        chatId: "chat-1",
        content: "My old message",
        createdAt: new Date(now - 16 * 60 * 1000).toISOString(),
        editedAt: null,
        user: { _id: "user-a", username: "Alice", imageUrl: "" },
      },
      {
        _id: "msg-other-recent",
        chatId: "chat-1",
        content: "Bob's message",
        createdAt: new Date(now - 2 * 60 * 1000).toISOString(),
        editedAt: null,
        user: { _id: "user-b", username: "Bob", imageUrl: "" },
      },
    ];

    renderChat();

    const editButtons = screen.getAllByRole("button", {
      name: "Edit message",
    });
    expect(editButtons).toHaveLength(1);
  });

  it("submits updated text via updateMessage mutation when sender edits a message", async () => {
    const user = userEvent.setup();
    const now = Date.now();
    mockMessages = [
      {
        _id: "msg-1",
        chatId: "chat-1",
        content: "Original text",
        createdAt: new Date(now - 2 * 60 * 1000).toISOString(),
        editedAt: null,
        user: { _id: "user-a", username: "Alice", imageUrl: "" },
      },
    ];
    mockUpdateMessage.mockResolvedValue({
      data: {
        updateMessage: {
          ...mockMessages[0],
          content: "Edited text",
          editedAt: new Date(now).toISOString(),
        },
      },
    });

    renderChat();

    await user.click(screen.getByRole("button", { name: "Edit message" }));
    const input = screen.getByLabelText("Edit message text");
    expect(input).toHaveValue("Original text");

    await user.clear(input);
    await user.type(input, "Edited text");
    await user.click(screen.getByRole("button", { name: "Save edit" }));

    await waitFor(() => {
      expect(mockUpdateMessage).toHaveBeenCalledWith({
        variables: {
          updateMessageInput: {
            chatId: "chat-1",
            messageId: "msg-1",
            content: "Edited text",
          },
        },
      });
    });
  });

  it("prevents submitting empty or whitespace-only edits", async () => {
    const user = userEvent.setup();
    const now = Date.now();
    mockMessages = [
      {
        _id: "msg-1",
        chatId: "chat-1",
        content: "Original text",
        createdAt: new Date(now - 2 * 60 * 1000).toISOString(),
        editedAt: null,
        user: { _id: "user-a", username: "Alice", imageUrl: "" },
      },
    ];

    renderChat();

    await user.click(screen.getByRole("button", { name: "Edit message" }));
    const input = screen.getByLabelText("Edit message text");
    await user.clear(input);
    await user.type(input, "   ");

    expect(screen.getByRole("button", { name: "Save edit" })).toBeDisabled();
    await user.keyboard("{Enter}");

    expect(mockUpdateMessage).not.toHaveBeenCalled();
    expect(snackVar()?.type).toBe("error");
  });

  it("shows server error message in snackbar when edit fails (e.g., edit window expired)", async () => {
    const user = userEvent.setup();
    const now = Date.now();
    mockMessages = [
      {
        _id: "msg-1",
        chatId: "chat-1",
        content: "Original text",
        createdAt: new Date(now - 14 * 60 * 1000).toISOString(),
        editedAt: null,
        user: { _id: "user-a", username: "Alice", imageUrl: "" },
      },
    ];
    mockUpdateMessage.mockRejectedValue({
      errors: [
        {
          extensions: {
            originalError: { message: "Edit window expired" },
          },
        },
      ],
    });

    renderChat();

    await user.click(screen.getByRole("button", { name: "Edit message" }));
    const input = screen.getByLabelText("Edit message text");
    await user.clear(input);
    await user.type(input, "Too late");
    await user.click(screen.getByRole("button", { name: "Save edit" }));

    await waitFor(() => {
      expect(snackVar()).toEqual({
        message: "Edit window expired",
        type: "error",
      });
    });
  });

  it('displays "(edited)" only on messages with editedAt and preserves creation time and position', () => {
    const t1 = "2026-12-20T12:00:00.000Z";
    const t2 = "2026-12-20T12:01:00.000Z";
    const t3 = "2026-12-20T12:02:00.000Z";
    mockMessages = [
      {
        _id: "msg-1",
        chatId: "chat-1",
        content: "First message",
        createdAt: t1,
        editedAt: null,
        user: { _id: "user-b", username: "Bob", imageUrl: "" },
      },
      {
        _id: "msg-2",
        chatId: "chat-1",
        content: "Second message edited",
        createdAt: t2,
        editedAt: "2026-12-20T12:10:00.000Z",
        user: { _id: "user-a", username: "Alice", imageUrl: "" },
      },
      {
        _id: "msg-3",
        chatId: "chat-1",
        content: "Third message",
        createdAt: t3,
        editedAt: null,
        user: { _id: "user-b", username: "Bob", imageUrl: "" },
      },
    ];

    renderChat();

    const editedLabels = screen.getAllByText(/\(edited\)/);
    expect(editedLabels).toHaveLength(1);
    expect(editedLabels[0].textContent).toContain(
      new Date(t2).toLocaleTimeString()
    );

    const bubbles = [
      screen.getByText("First message"),
      screen.getByText("Second message edited"),
      screen.getByText("Third message"),
    ];
    expect(
      bubbles[0].compareDocumentPosition(bubbles[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      bubbles[1].compareDocumentPosition(bubbles[2]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
