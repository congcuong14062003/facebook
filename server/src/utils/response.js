export const sendSuccess = (
  res,
  { status = 200, message = "Thao tác thành công", data = null, meta },
) =>
  res.status(status).json({
    success: true,
    message,
    data,
    ...(meta ? { meta } : {}),
  });

