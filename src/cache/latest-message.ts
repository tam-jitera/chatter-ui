import { ApolloCache } from "@apollo/client";
import { Message } from "../gql/graphql";
import { getChatsDocument } from "../hooks/useGetChats";
import { isStaleEdit } from "./messages";

export const updateLatestMessage = (
  cache: ApolloCache,
  message: Message
) => {
  const chats = [
    ...(cache.readQuery({ query: getChatsDocument })?.chats || []),
  ];
  const cachedChatIndex = chats.findIndex(
    (chat) => chat._id === message.chatId
  );
  if (cachedChatIndex === -1) {
    return;
  }
  const cachedChat = chats[cachedChatIndex];
  const cachedChatCopy = { ...cachedChat };
  cachedChatCopy.latestMessage = message;
  chats[cachedChatIndex] = cachedChatCopy;
  cache.writeQuery({
    query: getChatsDocument,
    data: {
      chats,
    },
  });
};

export const updateLatestMessageIfMatch = (
  cache: ApolloCache,
  message: Message
) => {
  const chats = [
    ...(cache.readQuery({ query: getChatsDocument })?.chats || []),
  ];
  const cachedChatIndex = chats.findIndex(
    (chat) => chat._id === message.chatId
  );
  if (cachedChatIndex === -1) {
    return;
  }
  const cachedChat = chats[cachedChatIndex];
  if (cachedChat.latestMessage?._id !== message._id) {
    return;
  }
  if (isStaleEdit(cachedChat.latestMessage, message)) {
    return;
  }
  const cachedChatCopy = { ...cachedChat, latestMessage: message };
  chats[cachedChatIndex] = cachedChatCopy;
  cache.writeQuery({
    query: getChatsDocument,
    data: {
      chats,
    },
  });
};
