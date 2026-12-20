import { describe, expect, it } from "vitest";
import { InMemoryCache } from "@apollo/client";
import { editMessageInCache, isStaleEdit } from "./messages";
import { updateLatestMessageIfMatch } from "./latest-message";
import { getMessagesDocument } from "../hooks/useGetMessages";
import { getChatsDocument } from "../hooks/useGetChats";
import { PAGE_SIZE } from "../constants/page-size";
import { Message } from "../gql/graphql";

const createTestCache = () =>
  new InMemoryCache({
    typePolicies: {
      Query: {
        fields: {
          chats: {
            keyArgs: false,
          },
          messages: {
            keyArgs: ["chatId"],
          },
        },
      },
    },
  });

const makeUser = (id = "user-1") => ({
  __typename: "User" as const,
  _id: id,
  email: `${id}@example.com`,
  username: id,
  imageUrl: "https://example.com/a.png",
});

const makeMessage = (overrides: Partial<Message> = {}): Message => ({
  __typename: "Message",
  _id: "msg-1",
  chatId: "chat-1",
  content: "Original text",
  createdAt: "2026-12-20T12:00:00.000Z",
  editedAt: null,
  user: makeUser(),
  ...overrides,
});

describe("message edit cache helpers", () => {
  it("detects stale edits when existing editedAt is newer than incoming editedAt", () => {
    expect(
      isStaleEdit(
        { editedAt: "2026-12-20T12:05:00.000Z" },
        { editedAt: "2026-12-20T12:04:00.000Z" }
      )
    ).toBe(true);

    expect(
      isStaleEdit(
        { editedAt: "2026-12-20T12:04:00.000Z" },
        { editedAt: "2026-12-20T12:05:00.000Z" }
      )
    ).toBe(false);

    expect(
      isStaleEdit({ editedAt: null }, { editedAt: "2026-12-20T12:05:00.000Z" })
    ).toBe(false);
  });

  it("updates message content and editedAt in place while preserving createdAt and order", () => {
    const cache = createTestCache();
    const msg1 = makeMessage({
      _id: "msg-1",
      content: "First",
      createdAt: "2026-12-20T12:00:00.000Z",
    });
    const msg2 = makeMessage({
      _id: "msg-2",
      content: "Second",
      createdAt: "2026-12-20T12:01:00.000Z",
    });
    const msg3 = makeMessage({
      _id: "msg-3",
      content: "Third",
      createdAt: "2026-12-20T12:02:00.000Z",
    });

    const queryOptions = {
      query: getMessagesDocument,
      variables: { chatId: "chat-1", skip: 0, limit: PAGE_SIZE },
    };

    cache.writeQuery({
      ...queryOptions,
      data: { messages: [msg1, msg2, msg3] },
    });

    const editedMsg2 = makeMessage({
      ...msg2,
      content: "Second (updated)",
      editedAt: "2026-12-20T12:05:00.000Z",
    });

    editMessageInCache(cache, editedMsg2);

    const cached = cache.readQuery(queryOptions);
    expect(cached?.messages.map((m) => m._id)).toEqual([
      "msg-1",
      "msg-2",
      "msg-3",
    ]);
    expect(cached?.messages[1].content).toBe("Second (updated)");
    expect(cached?.messages[1].editedAt).toBe("2026-12-20T12:05:00.000Z");
    expect(cached?.messages[1].createdAt).toBe("2026-12-20T12:01:00.000Z");
  });

  it("ignores stale out-of-order edit updates", () => {
    const cache = createTestCache();
    const newerEdit = makeMessage({
      _id: "msg-1",
      content: "Newer edit",
      editedAt: "2026-12-20T12:06:00.000Z",
    });

    const queryOptions = {
      query: getMessagesDocument,
      variables: { chatId: "chat-1", skip: 0, limit: PAGE_SIZE },
    };
    cache.writeQuery({
      ...queryOptions,
      data: { messages: [newerEdit] },
    });

    const staleEdit = makeMessage({
      _id: "msg-1",
      content: "Older edit",
      editedAt: "2026-12-20T12:04:00.000Z",
    });

    editMessageInCache(cache, staleEdit);

    const cached = cache.readQuery(queryOptions);
    expect(cached?.messages[0].content).toBe("Newer edit");
    expect(cached?.messages[0].editedAt).toBe("2026-12-20T12:06:00.000Z");
  });

  it("updates chat latestMessage only when the edited message is the latestMessage", () => {
    const cache = createTestCache();
    const latestMsg = makeMessage({ _id: "msg-latest", content: "Latest" });

    cache.writeQuery({
      query: getChatsDocument,
      variables: { skip: 0, limit: PAGE_SIZE },
      data: {
        chats: [
          {
            __typename: "Chat",
            _id: "chat-1",
            name: "General",
            latestMessage: latestMsg,
          },
        ],
      },
    });

    // Editing an older message must NOT overwrite latestMessage
    updateLatestMessageIfMatch(
      cache,
      makeMessage({
        _id: "msg-older",
        content: "Edited older",
        editedAt: "2026-12-20T12:05:00.000Z",
      })
    );
    let cachedChats = cache.readQuery({
      query: getChatsDocument,
      variables: { skip: 0, limit: PAGE_SIZE },
    });
    expect(cachedChats?.chats[0].latestMessage?._id).toBe("msg-latest");
    expect(cachedChats?.chats[0].latestMessage?.content).toBe("Latest");

    // Editing the latest message updates it in place
    updateLatestMessageIfMatch(
      cache,
      makeMessage({
        _id: "msg-latest",
        content: "Edited latest",
        editedAt: "2026-12-20T12:05:00.000Z",
      })
    );
    cachedChats = cache.readQuery({
      query: getChatsDocument,
      variables: { skip: 0, limit: PAGE_SIZE },
    });
    expect(cachedChats?.chats[0].latestMessage?.content).toBe("Edited latest");
    expect(cachedChats?.chats[0].latestMessage?.editedAt).toBe(
      "2026-12-20T12:05:00.000Z"
    );
  });
});
