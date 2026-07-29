import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const enabled = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
const transport = enabled
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    })
  : null;

const send = async ({ to, subject, heading, content, actionLabel, actionUrl }) => {
  if (!transport) return false;
  await transport.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text: `${heading}\n\n${content}\n\n${actionLabel}: ${actionUrl}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#252238">
        <div style="font-size:22px;font-weight:800;color:#6550e9">ConnectHub</div>
        <h1 style="font-size:24px;margin:28px 0 12px">${heading}</h1>
        <p style="line-height:1.7;color:#625f70">${content}</p>
        <a href="${actionUrl}" style="display:inline-block;margin-top:18px;padding:12px 20px;border-radius:10px;background:#6550e9;color:#fff;text-decoration:none;font-weight:700">${actionLabel}</a>
        <p style="margin-top:28px;font-size:12px;color:#9793a5">Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.</p>
      </div>
    `,
  });
  return true;
};

export const sendVerificationEmail = (user, token) =>
  send({
    to: user.email,
    subject: "Xác thực tài khoản ConnectHub",
    heading: `Chào ${user.fullName}!`,
    content: "Hãy xác thực địa chỉ email để bảo vệ tài khoản và sử dụng đầy đủ tính năng.",
    actionLabel: "Xác thực email",
    actionUrl: `${env.CLIENT_URL.split(",")[0]}/verify-email?token=${encodeURIComponent(token)}`,
  });

export const sendPasswordResetEmail = (user, token) =>
  send({
    to: user.email,
    subject: "Đặt lại mật khẩu ConnectHub",
    heading: "Yêu cầu đặt lại mật khẩu",
    content: "Liên kết này có hiệu lực trong 30 phút.",
    actionLabel: "Đặt lại mật khẩu",
    actionUrl: `${env.CLIENT_URL.split(",")[0]}/reset-password?token=${encodeURIComponent(token)}`,
  });

