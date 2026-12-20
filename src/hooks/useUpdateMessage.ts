import { useMutation } from "@apollo/client/react";
import { ApolloCache } from "@apollo/client";
import { graphql } from "../gql";
import { editMessageInCache } from "../cache/messages";
import { updateLatestMessageIfMatch } from "../cache/latest-message";

export const updateMessageDocument = graphql(`
  mutation UpdateMessage($updateMessageInput: UpdateMessageInput!) {
    updateMessage(updateMessageInput: $updateMessageInput) {
      ...MessageFragment
    }
  }
`);

const useUpdateMessage = () => {
  return useMutation(updateMessageDocument, {
    update(cache: ApolloCache, { data }: any) {
      if (data?.updateMessage) {
        editMessageInCache(cache, data.updateMessage);
        updateLatestMessageIfMatch(cache, data.updateMessage);
      }
    },
  });
};

export { useUpdateMessage };
