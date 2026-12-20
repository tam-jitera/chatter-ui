import { ApolloCache } from "@apollo/client";
import { Message } from "../gql/graphql";
import { getMessagesDocument } from "../hooks/useGetMessages";
import { PAGE_SIZE } from "../constants/page-size";
import { MessageFragment } from "../fragments/message.fragment";

export const isStaleEdit = (
  existing: Pick<Message, "editedAt"> | null | undefined,
  incoming: Pick<Message, "editedAt">
) => {
  if (!existing?.editedAt || !incoming.editedAt) {
    return false;
  }
  return (
    new Date(existing.editedAt).getTime() >
    new Date(incoming.editedAt).getTime()
  );
};

export const updateMessages = (cache: ApolloCache, message: Message) => {
  const messagesQueryOptions = {
    query: getMessagesDocument,
    variables: {
      chatId: message.chatId,
      skip: 0,
      limit: PAGE_SIZE,
    },
  };
  const messages = cache.readQuery({ ...messagesQueryOptions });
  cache.writeQuery({
    ...messagesQueryOptions,
    data: {
      messages: (messages?.messages || []).concat(message),
    },
  });
};

export const editMessageInCache = (cache: ApolloCache, message: Message) => {
  const cacheId = cache.identify({
    __typename: "Message",
    _id: message._id,
  });
  if (cacheId) {
    const existingFragment = cache.readFragment<Message>({
      id: cacheId,
      fragment: MessageFragment,
      fragmentName: "MessageFragment",
    });
    if (isStaleEdit(existingFragment, message)) {
      return;
    }
    cache.writeFragment({
      id: cacheId,
      fragment: MessageFragment,
      fragmentName: "MessageFragment",
      data: message,
    });
  }

  const messagesQueryOptions = {
    query: getMessagesDocument,
    variables: {
      chatId: message.chatId,
      skip: 0,
      limit: PAGE_SIZE,
    },
  };
  const cached = cache.readQuery({ ...messagesQueryOptions });
  if (!cached?.messages) {
    return;
  }
  const index = cached.messages.findIndex((m) => m._id === message._id);
  if (index === -1) {
    return;
  }
  if (isStaleEdit(cached.messages[index], message)) {
    return;
  }
  const updated = [...cached.messages];
  updated[index] = message;
  cache.writeQuery({
    ...messagesQueryOptions,
    data: {
      messages: updated,
    },
  });
};
