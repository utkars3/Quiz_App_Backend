const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const sendOTPEmail = async (email, otp, name) => {
  const mailOptions = {
    from: `"QuizMaster" <${process.env.SMTP_USER}>`,
    to: email,
    subject: 'Verify Your Email - QuizMaster',
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 480px; margin: 0 auto; background: linear-gradient(135deg, #0a0a1a 0%, #1a1a2e 100%); border-radius: 16px; overflow: hidden;">
        <div style="padding: 40px 32px; text-align: center;">
          <div style="width: 64px; height: 64px; margin: 0 auto 24px; background: linear-gradient(135deg, #7c3aed, #06b6d4); border-radius: 16px; display: flex; align-items: center; justify-content: center;">
            <span style="font-size: 32px; line-height: 64px;">🎓</span>
          </div>
          <h1 style="color: #ffffff; font-size: 24px; margin: 0 0 8px;">Email Verification</h1>
          <p style="color: #94a3b8; font-size: 14px; margin: 0 0 32px;">Hey ${name}, use the code below to verify your email</p>
          <div style="background: rgba(124, 58, 237, 0.15); border: 1px solid rgba(124, 58, 237, 0.3); border-radius: 12px; padding: 24px; margin: 0 0 24px;">
            <p style="color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 2px; margin: 0 0 8px;">Your OTP Code</p>
            <p style="color: #7c3aed; font-size: 36px; font-weight: 700; letter-spacing: 8px; margin: 0;">${otp}</p>
          </div>
          <p style="color: #64748b; font-size: 13px; margin: 0 0 8px;">This code expires in <strong style="color: #f59e0b;">10 minutes</strong></p>
          <p style="color: #475569; font-size: 12px; margin: 24px 0 0;">If you didn't request this, please ignore this email.</p>
        </div>
        <div style="background: rgba(255,255,255,0.03); padding: 16px 32px; text-align: center; border-top: 1px solid rgba(255,255,255,0.05);">
          <p style="color: #475569; font-size: 11px; margin: 0;">© ${new Date().getFullYear()} QuizMaster. All rights reserved.</p>
        </div>
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
};

module.exports = { sendOTPEmail };
