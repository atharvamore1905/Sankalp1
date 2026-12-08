/**
 * Safely extract a human-readable string from an Axios / FastAPI error response.
 * Prevents React runtime crashes when FastAPI returns Pydantic validation arrays
 * (objects with { type, loc, msg, input }) in `response.data.detail`.
 */
export function formatApiError(error, fallback = "Something went wrong. Please try again.") {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const field = Array.isArray(item.loc)
            ? item.loc.filter((part) => part !== "body").join(".")
            : "";
          const msg = item.msg || "Invalid input";
          return field ? `${field}: ${msg}` : msg;
        }
        return null;
      })
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.slice(0, 2).join(" • ");
    }
  }
  if (detail && typeof detail === "object" && typeof detail.msg === "string") {
    return detail.msg;
  }
  if (typeof error?.message === "string" && error.message.trim() && !error.message.startsWith("Request failed")) {
    return error.message;
  }
  return fallback;
}
