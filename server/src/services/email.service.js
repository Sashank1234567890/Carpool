import nodemailer from "nodemailer";

const sendEmail = async ({ to, subject, text, html }) => {
    const {
        SMTP_HOST,
        SMTP_PORT,
        SMTP_USER,
        SMTP_PASS
    } = process.env;

    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
        if (process.env.NODE_ENV === "development") {
            console.warn(`[DEV EMAIL] To: ${to} | Subject: ${subject} | Body: ${text}`);
            return;
        }
        throw new Error("SMTP_NOT_CONFIGURED");
    }

    const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT || 587),
        secure: Number(SMTP_PORT || 587) === 465,
        auth: {
            user: SMTP_USER,
            pass: SMTP_PASS
        }
    });

    await transporter.sendMail({
        from: process.env.EMAIL_FROM || SMTP_USER,
        to,
        subject,
        text,
        html
    });
};

export default sendEmail;
