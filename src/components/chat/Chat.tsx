import { useLocation, useParams } from "react-router-dom";
import { useGetChat } from "../../hooks/useGetChat";
import {
  Avatar,
  Box,
  Divider,
  Grid,
  IconButton,
  InputBase,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import EditIcon from "@mui/icons-material/Edit";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import { useCreateMessage } from "../../hooks/useCreateMessage";
import { useUpdateMessage } from "../../hooks/useUpdateMessage";
import { useGetMe } from "../../hooks/useGetMe";
import { useEffect, useRef, useState } from "react";
import { useGetMessages } from "../../hooks/useGetMessages";
import { PAGE_SIZE } from "../../constants/page-size";
import { useCountMessages } from "../../hooks/useCountMessages";
import InfiniteScroll from "react-infinite-scroller";
import { extractErrorMessage } from "../../utils/errors";
import { snackVar } from "../../constants/snack";
import { UNKNOWN_ERROR_MESSAGE } from "../../constants/errors";

export const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000;

const Chat = () => {
  const params = useParams();
  const [message, setMessage] = useState("");
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const chatId = params._id!;
  const { data } = useGetChat({ _id: chatId });
  const { data: meData } = useGetMe();
  const [createMessage] = useCreateMessage();
  const [updateMessage] = useUpdateMessage();
  const { data: messages, fetchMore } = useGetMessages({
    chatId,
    skip: 0,
    limit: PAGE_SIZE,
  });
  const divRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const { messagesCount, countMessages } = useCountMessages(chatId);

  useEffect(() => {
    countMessages();
  }, [countMessages]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 15_000);
    return () => clearInterval(interval);
  }, []);

  const scrollToBottom = () => divRef.current?.scrollIntoView();

  useEffect(() => {
    setEditingMessageId(null);
    setEditingContent("");
  }, [location.pathname]);

  useEffect(() => {
    if (messages?.messages && messages.messages.length <= PAGE_SIZE) {
      setMessage("");
      scrollToBottom();
    }
  }, [location.pathname, messages?.messages.length]);

  const handleCreateMessage = async () => {
    await createMessage({
      variables: { createMessageInput: { content: message, chatId } },
    });
    setMessage("");
    scrollToBottom();
  };

  const canEditMessage = (msg: { user: { _id: string }; createdAt: any }) => {
    if (!meData?.me?._id || meData.me._id !== msg.user._id) {
      return false;
    }
    return now - new Date(msg.createdAt).getTime() <= MESSAGE_EDIT_WINDOW_MS;
  };

  const handleStartEdit = (messageId: string, currentContent: string) => {
    setEditingMessageId(messageId);
    setEditingContent(currentContent);
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditingContent("");
  };

  const handleSaveEdit = async (messageId: string) => {
    if (!editingContent.trim()) {
      snackVar({
        message: "Message content cannot be empty.",
        type: "error",
      });
      return;
    }
    try {
      setIsSavingEdit(true);
      await updateMessage({
        variables: {
          updateMessageInput: {
            chatId,
            messageId,
            content: editingContent,
          },
        },
      });
      setEditingMessageId(null);
      setEditingContent("");
    } catch (err) {
      const errorMessage = extractErrorMessage(err);
      snackVar({
        message: errorMessage || UNKNOWN_ERROR_MESSAGE,
        type: "error",
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <Stack sx={{ height: "100%", justifyContent: "space-between" }}>
      <h1>{data?.chat.name}</h1>
      <Box sx={{ height: "75vh", overflow: "auto" }}>
        {/* @ts-expect-error React 19 type compatibility */}
        <InfiniteScroll
          pageStart={0}
          isReverse={true}
          loadMore={() =>
            fetchMore({ variables: { skip: messages?.messages.length } })
          }
          hasMore={
            messages && messagesCount
              ? messages.messages.length < messagesCount
              : false
          }
          useWindow={false}
        >
          {messages &&
            [...messages.messages]
              .sort(
                (messageA, messageB) =>
                  new Date(messageA.createdAt).getTime() -
                  new Date(messageB.createdAt).getTime()
              )
              .map((msg) => {
                const isEditing = editingMessageId === msg._id;
                const editable = canEditMessage(msg);
                return (
                  <Grid
                    key={msg._id}
                    container
                    alignItems="center"
                    marginBottom="1rem"
                  >
                    <Grid size={{ xs: 2, lg: 1 }}>
                      <Stack
                        spacing={1}
                        alignItems="center"
                        justifyContent="center"
                      >
                        <Avatar
                          src={msg.user.imageUrl}
                          sx={{ width: 52, height: 52 }}
                        />
                        <Typography variant="caption">
                          {msg.user.username}
                        </Typography>
                      </Stack>
                    </Grid>
                    <Grid size={{ xs: 10, lg: 11 }}>
                      <Stack>
                        {isEditing ? (
                          <Paper
                            sx={{
                              p: "2px 6px",
                              display: "flex",
                              alignItems: "center",
                              maxWidth: "32rem",
                            }}
                          >
                            <InputBase
                              sx={{ ml: 1, flex: 1 }}
                              value={editingContent}
                              onChange={(event) =>
                                setEditingContent(event.target.value)
                              }
                              inputProps={{ "aria-label": "Edit message text" }}
                              autoFocus
                              onKeyDown={async (event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  await handleSaveEdit(msg._id);
                                } else if (event.key === "Escape") {
                                  handleCancelEdit();
                                }
                              }}
                            />
                            <IconButton
                              size="small"
                              color="primary"
                              aria-label="Save edit"
                              disabled={isSavingEdit || !editingContent.trim()}
                              onClick={() => handleSaveEdit(msg._id)}
                            >
                              <CheckIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              aria-label="Cancel edit"
                              disabled={isSavingEdit}
                              onClick={handleCancelEdit}
                            >
                              <CloseIcon fontSize="small" />
                            </IconButton>
                          </Paper>
                        ) : (
                          <Stack
                            direction="row"
                            alignItems="center"
                            spacing={0.5}
                          >
                            <Paper sx={{ width: "fit-content" }}>
                              <Typography sx={{ padding: "0.9rem" }}>
                                {msg.content}
                              </Typography>
                            </Paper>
                            {editable && (
                              <IconButton
                                size="small"
                                aria-label="Edit message"
                                onClick={() =>
                                  handleStartEdit(msg._id, msg.content)
                                }
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            )}
                          </Stack>
                        )}
                        <Typography
                          variant="caption"
                          sx={{ marginLeft: "0.25rem" }}
                        >
                          {new Date(msg.createdAt).toLocaleTimeString()} -{" "}
                          {new Date(msg.createdAt).toLocaleDateString()}
                          {msg.editedAt ? " (edited)" : ""}
                        </Typography>
                      </Stack>
                    </Grid>
                  </Grid>
                );
              })}
          <div ref={divRef}></div>
        </InfiniteScroll>
      </Box>
      <Paper
        sx={{
          p: "2px 4px",
          display: "flex",
          justifySelf: "flex-end",
          alignItems: "center",
          width: "100%",
          margin: "1rem 0",
        }}
      >
        <InputBase
          sx={{ ml: 1, flex: 1, width: "100%" }}
          onChange={(event) => setMessage(event.target.value)}
          value={message}
          placeholder="Message"
          onKeyDown={async (event) => {
            if (event.key === "Enter") {
              await handleCreateMessage();
            }
          }}
        />
        <Divider sx={{ height: 28, m: 0.5 }} orientation="vertical" />
        <IconButton
          onClick={handleCreateMessage}
          color="primary"
          sx={{ p: "10px" }}
        >
          <SendIcon />
        </IconButton>
      </Paper>
    </Stack>
  );
};

export default Chat;
