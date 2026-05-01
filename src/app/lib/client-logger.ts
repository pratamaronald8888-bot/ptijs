export const logClientError = (message: string, error?: unknown) => {
  if (!import.meta.env.DEV) {
    return;
  }

  if (typeof console === "undefined" || typeof console.error !== "function") {
    return;
  }

  if (typeof error === "undefined") {
    console.error(message);
    return;
  }

  console.error(message, error);
};
