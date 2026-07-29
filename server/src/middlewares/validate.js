import { ApiError } from "../utils/api-error.js";

export const validate = (schema, target = "body") => (req, _res, next) => {
  const parsed = schema.safeParse(req[target]);
  if (!parsed.success) {
    return next(
      new ApiError(
        422,
        "Dữ liệu không hợp lệ",
        parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      ),
    );
  }
  req[target] = parsed.data;
  return next();
};

