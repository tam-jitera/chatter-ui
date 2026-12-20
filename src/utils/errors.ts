const extractErrorMessage = (err: any) => {
  const graphQLError = err?.graphQLErrors?.[0] ?? err?.errors?.[0];
  const errorMessage =
    graphQLError?.extensions?.originalError?.message ?? graphQLError?.message;
  if (!errorMessage) {
    return;
  }
  if (Array.isArray(errorMessage)) {
    return formatErrorMessage(errorMessage[0]);
  } else {
    return formatErrorMessage(errorMessage);
  }
};

const formatErrorMessage = (errorMessage: string) => {
  return errorMessage.charAt(0).toUpperCase() + errorMessage.slice(1);
};

export { extractErrorMessage };
