export const pageParams = (query, defaultLimit = 20, maxLimit = 50) => {
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const limit = Math.min(
    maxLimit,
    Math.max(1, Number.parseInt(query.limit ?? String(defaultLimit), 10) || defaultLimit),
  );
  return { page, limit, skip: (page - 1) * limit };
};

export const cursorParams = (query, defaultLimit = 10, maxLimit = 30) => ({
  cursor: typeof query.cursor === "string" ? query.cursor : undefined,
  limit: Math.min(
    maxLimit,
    Math.max(1, Number.parseInt(query.limit ?? String(defaultLimit), 10) || defaultLimit),
  ),
});

