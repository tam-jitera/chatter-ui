import { useSubscription } from "@apollo/client/react";
import { graphql } from "../gql";
import { SubscriptionMessageUpdatedArgs } from "../gql/graphql";
import { editMessageInCache } from "../cache/messages";
import { updateLatestMessageIfMatch } from "../cache/latest-message";

export const messageUpdatedDocument = graphql(`
  subscription messageUpdated($chatIds: [String!]!) {
    messageUpdated(chatIds: $chatIds) {
      ...MessageFragment
    }
  }
`);

export const useMessageUpdated = (
  variables: SubscriptionMessageUpdatedArgs
) => {
  return useSubscription(messageUpdatedDocument, {
    variables,
    skip: variables.chatIds.length === 0,
    onData: ({ client, data }: any) => {
      if (data.data?.messageUpdated) {
        editMessageInCache(client.cache, data.data.messageUpdated);
        updateLatestMessageIfMatch(client.cache, data.data.messageUpdated);
      }
    },
  });
};
