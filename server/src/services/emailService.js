import nodemailer from 'nodemailer';
import config from '../config/index.js';
import logger from '../config/logger.js';

/**
 * Email service for verification and password-reset messages.
 *
 * Priority: Resend HTTP API (works on hosts that block outbound SMTP, e.g. Render).
 * Fallback: SMTP (Gmail) when Resend is not configured.
 * Dev mode: logs emails to console when neither is configured.
 */

let transporter = null;
let resend = null;

// Lazy-init Resend client when RESEND_API_KEY is set.
const getResend = async () => {
  if (resend) return resend;
  if (!config.email.resendApiKey) return null;

  try {
    const { Resend } = await import('resend');
    resend = new Resend(config.email.resendApiKey);
    logger.info('[email] Resend API ready (HTTP)');
    return resend;
  } catch (err) {
    logger.error(`[email] Resend init failed: ${err.message}`);
    return null;
  }
};

const getTransporter = () => {
  if (transporter) return transporter;
  if (!config.email.user || !config.email.password) return null;

  transporter = nodemailer.createTransport({
    host: config.email.host,
    port: config.email.port,
    secure: config.email.port === 465,
    auth: { user: config.email.user, pass: config.email.password },
    pool: true,
    maxConnections: 3,
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 20000,
  });

  transporter.verify().then(
    () => logger.info(`[email] SMTP ready (${config.email.host}:${config.email.port})`),
    (err) => logger.error(`[email] SMTP verify failed: ${err.message}`)
  );

  return transporter;
};

const send = async ({ to, subject, html }) => {
  // Priority 1: Resend HTTP API (bypasses SMTP firewall).
  const rs = await getResend();
  if (rs) {
    try {
      const { data } = await rs.emails.send({
        from: config.email.from,
        to,
        subject,
        html,
      });
      logger.info(`[email:resend] Sent "${subject}" to ${to} (id: ${data.id})`);
      return { id: data.id };
    } catch (err) {
      logger.error(`[email:resend] FAILED to send "${subject}" to ${to}: ${err.message}`);
      return { error: err.message };
    }
  }

  // Fallback 2: SMTP (with 1 automatic retry on fresh connection if pooled socket dropped).
  const tx = getTransporter();
  if (tx) {
    try {
      const info = await tx.sendMail({ from: config.email.from, to, subject, html });
      logger.info(`[email:smtp] Sent "${subject}" to ${to} (id: ${info.messageId})`);
      return info;
    } catch (err) {
      logger.warn(`[email:smtp] First attempt failed for ${to} (${err.message}), retrying on fresh connection...`);
      try {
        try {
          tx.close?.();
        } catch {}
        transporter = null;
        const freshTx = getTransporter();
        if (freshTx) {
          const retryInfo = await freshTx.sendMail({ from: config.email.from, to, subject, html });
          logger.info(`[email:smtp:retry] Sent "${subject}" to ${to} (id: ${retryInfo.messageId})`);
          return retryInfo;
        }
      } catch (retryErr) {
        logger.error(`[email:smtp] FAILED to send "${subject}" to ${to}: ${retryErr.message}`);
        return { error: retryErr.message };
      }
      logger.error(`[email:smtp] FAILED to send "${subject}" to ${to}: ${err.message}`);
      return { error: err.message };
    }
  }

  // Fallback 3: mock mode (dev, no config).
  logger.info(`[email:mock] To: ${to} | Subject: ${subject}`);
  logger.debug(`[email:mock] Body: ${html}`);
  return { mocked: true };
};

const baseTemplate = (title, body, ctaText, ctaUrl) => `
  <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
    <div style="background: linear-gradient(135deg, #6366f1, #8b5cf6); padding: 24px; border-radius: 12px 12px 0 0;">
      <h1 style="color: #fff; margin: 0; font-size: 22px;">AI Chart Scanner</h1>
    </div>
    <div style="background: #fff; border: 1px solid #e5e7eb; border-top: none; padding: 28px; border-radius: 0 0 12px 12px;">
      <h2 style="color: #111827; margin-top: 0;">${title}</h2>
      <p style="color: #4b5563; line-height: 1.6;">${body}</p>
      ${
        ctaUrl
          ? `<a href="${ctaUrl}" style="display:inline-block; margin-top:16px; background:#6366f1; color:#fff; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600;">${ctaText}</a>
             <p style="color:#9ca3af; font-size:12px; margin-top:20px;">Or copy this link: ${ctaUrl}</p>`
          : ''
      }
    </div>
    <p style="color:#9ca3af; font-size:12px; text-align:center; margin-top:16px;">© ${new Date().getFullYear()} AI Chart Scanner. All rights reserved.</p>
  </div>`;

export const sendVerificationEmail = async (user, code) => {
  const codeBlock = `
    <div style="margin:24px 0; text-align:center;">
      <div style="display:inline-block; background:#f3f4f6; border:1px solid #e5e7eb; border-radius:10px; padding:16px 28px;">
        <span style="font-size:34px; font-weight:700; letter-spacing:10px; color:#111827; font-family:'Courier New',monospace;">${code}</span>
      </div>
      <p style="color:#9ca3af; font-size:12px; margin-top:12px;">Ce code expire dans 15 minutes.</p>
    </div>`;
  return send({
    to: user.email,
    subject: 'Votre code de vérification — AI Chart Scanner',
    html: baseTemplate(
      'Confirmez votre email',
      `Bienvenue ! Saisissez le code ci-dessous dans l'application pour activer votre compte et commencer à analyser vos graphiques.${codeBlock}`,
      null,
      null
    ),
  });
};

export const sendPasswordResetEmail = async (user, token) => {
  const url = `${config.frontendUrl}/reset-password?token=${token}&email=${encodeURIComponent(user.email)}`;
  return send({
    to: user.email,
    subject: 'Reset your password — AI Chart Scanner',
    html: baseTemplate(
      'Reset your password',
      'We received a request to reset your password. This link expires in 1 hour. If you did not request this, you can safely ignore this email.',
      'Reset Password',
      url
    ),
  });
};

export const sendWelcomeEmail = async (user) =>
  send({
    to: user.email,
    subject: 'Welcome to AI Chart Scanner',
    html: baseTemplate(
      `Welcome${user.firstName ? `, ${user.firstName}` : ''}!`,
      'Your email is verified and your account is ready. Upload a chart screenshot and get an institutional-grade analysis in seconds.',
      'Open Dashboard',
      `${config.frontendUrl}/dashboard`
    ),
  });

/**
 * Sends a real-time trading opportunity alert email to a subscriber.
 * Automatically respects the user's subscription and trading plan rules.
 */
export const sendOpportunityAlertEmail = async (user, opportunity) => {
  const isBuy = opportunity.direction === 'BUY';
  const color = isBuy ? '#10b981' : '#ef4444';
  const directionBadge = `<span style="background:${color}; color:#fff; padding:4px 10px; border-radius:6px; font-weight:700; font-size:14px;">${opportunity.direction}</span>`;

  const detailsHtml = `
    <div style="margin:20px 0; background:#f9fafb; border:1px solid #e5e7eb; border-radius:12px; padding:18px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
        <span style="font-size:20px; font-weight:800; color:#111827;">${opportunity.symbol} (${opportunity.timeframe})</span>
        ${directionBadge}
      </div>

      <div style="margin-bottom:12px; font-size:13px; color:#4b5563;">
        <strong>Stratégie :</strong> ${opportunity.strategyMatched || 'SMC'} &bull;
        <strong>Probabilité :</strong> <span style="color:#6366f1; font-weight:700;">${opportunity.confidenceScore}%</span> &bull;
        <strong>R:R :</strong> ${opportunity.riskRewardRatio || '1:2.5'}
      </div>

      <table style="width:100%; border-collapse:collapse; margin-top:10px; font-size:13px; font-family:monospace;">
        <tr style="border-bottom:1px solid #e5e7eb;">
          <td style="padding:6px 0; color:#6b7280;">Prix d'Entrée :</td>
          <td style="padding:6px 0; text-align:right; font-weight:700; color:#111827;">${opportunity.entry}</td>
        </tr>
        <tr style="border-bottom:1px solid #e5e7eb;">
          <td style="padding:6px 0; color:#ef4444;">Stop Loss :</td>
          <td style="padding:6px 0; text-align:right; font-weight:700; color:#ef4444;">${opportunity.stopLoss}</td>
        </tr>
        <tr style="border-bottom:1px solid #e5e7eb;">
          <td style="padding:6px 0; color:#10b981;">Take Profit 1 :</td>
          <td style="padding:6px 0; text-align:right; font-weight:700; color:#10b981;">${opportunity.takeProfit1}</td>
        </tr>
        <tr>
          <td style="padding:6px 0; color:#10b981;">Take Profit 2 :</td>
          <td style="padding:6px 0; text-align:right; font-weight:700; color:#10b981;">${opportunity.takeProfit2}</td>
        </tr>
      </table>

      ${
        opportunity.rationale
          ? `<p style="margin-top:14px; font-size:13px; color:#374151; line-height:1.5;"><strong>Analyse :</strong> ${opportunity.rationale}</p>`
          : ''
      }
    </div>
  `;

  return send({
    to: user.email,
    subject: `🚨 Opportunité Détectée : ${opportunity.direction} sur ${opportunity.symbol} (${opportunity.confidenceScore}%)`,
    html: baseTemplate(
      `Nouvelle Opportunité en Temps Réel`,
      `L'Opportunity Scanner a identifié un setup à haute probabilité de réussite aligné avec votre stratégie :${detailsHtml}`,
      'Consulter sur la Plateforme',
      `${config.frontendUrl}/dashboard/opportunities`
    ),
  });
};

/**
 * Notify admin when a new VIP Partner submits their post-payment identification form.
 */
export const sendAdminPartnershipNotification = async ({
  fullName,
  email,
  phone,
  paymentRef,
  amount,
  currency,
  signatureName,
  signatureDataUrl,
  signedAt,
  signedTermsSnapshot,
}) => {
  const adminEmail = config.admin?.email || config.email?.user;
  if (!adminEmail) return false;

  const esc = (v = '') =>
    String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const safeSigImg =
    signatureDataUrl && String(signatureDataUrl).startsWith('data:image/')
      ? `<div style="margin-top:10px;"><p style="margin:0 0 6px; font-weight:600;">Signature numérique :</p><img src="${signatureDataUrl}" alt="Signature numérique" style="max-width:280px; max-height:110px; border:1px solid #cbd5e1; border-radius:8px; background:#ffffff; padding:6px;" /></div>`
      : '';

  const safeTerms = signedTermsSnapshot
    ? `<div style="margin-top:14px; padding:12px; border-radius:8px; background:#ffffff; border:1px solid #cbd5e1; font-size:12px; color:#334155; white-space:pre-wrap; max-height:360px; overflow:auto;"><strong>Document des Termes & Conditions signé :</strong>\n\n${esc(signedTermsSnapshot)}</div>`
    : '';

  const detailsHtml = `
    <div style="margin:18px 0; padding:16px; border-radius:10px; background:#f8fafc; border:1px solid #e2e8f0; font-size:14px; color:#1e293b;">
      <p style="margin:0 0 8px;"><strong>Nom complet :</strong> ${esc(fullName)}</p>
      <p style="margin:0 0 8px;"><strong>Email :</strong> ${esc(email)}</p>
      <p style="margin:0 0 8px;"><strong>Téléphone / WhatsApp :</strong> ${esc(phone)}</p>
      <p style="margin:0 0 8px;"><strong>Montant payé :</strong> ${Number(amount || 0).toLocaleString()} ${esc(currency || 'XOF')}</p>
      <p style="margin:0 0 8px;"><strong>Référence paiement :</strong> <code>${esc(paymentRef)}</code></p>
      <p style="margin:0 0 8px;"><strong>Signataire numérique :</strong> ${esc(signatureName || fullName)} (${signedAt ? new Date(signedAt).toLocaleString('fr-FR') : new Date().toLocaleString('fr-FR')})</p>
      ${safeSigImg}
      ${safeTerms}
    </div>
  `;

  return send({
    to: adminEmail,
    subject: `🤝 Nouveau Partenaire VIP inscrit : ${fullName} (${email})`,
    html: baseTemplate(
      'Nouveau Formulaire Partenaire Reçu',
      `Un utilisateur vient de souscrire au Programme de Partenariat VIP et d'obtenir son accès à vie.${detailsHtml}`,
      'Gérer les Partenaires (Admin)',
      `${config.frontendUrl}/admin/partnership`
    ),
  });
};

/**
 * Send a branded product-update / announcement email from Admin Dashboard to a registered user.
 */
export const sendAdminBroadcastEmail = async (
  user,
  { subject, title, content, ctaText = '', ctaUrl = '' }
) => {
  const esc = (v = '') =>
    String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const greetingName = user?.firstName ? ` ${esc(user.firstName)}` : '';
  const lines = String(content || '').split(/\r?\n/);
  const htmlParts = [`<p style="margin:0 0 14px; color:#111827; font-weight:600;">Bonjour${greetingName},</p>`];
  let inList = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (/^[-•*]\s+/.test(line)) {
      if (!inList) {
        htmlParts.push('<ul style="margin:10px 0 14px 18px; padding:0; color:#374151; line-height:1.65;">');
        inList = true;
      }
      htmlParts.push(`<li style="margin-bottom:6px;">${esc(line.replace(/^[-•*]\s+/, ''))}</li>`);
    } else {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      htmlParts.push(`<p style="margin:0 0 12px; color:#374151; line-height:1.65;">${esc(line)}</p>`);
    }
  }
  if (inList) htmlParts.push('</ul>');

  const trimmedCtaUrl = String(ctaUrl || '').trim();
  const resolvedCtaUrl = trimmedCtaUrl
    ? /^https?:\/\//i.test(trimmedCtaUrl)
      ? trimmedCtaUrl
      : `${String(config.frontendUrl || '').replace(/\/$/, '')}${trimmedCtaUrl.startsWith('/') ? '' : '/'}${trimmedCtaUrl}`
    : null;

  return send({
    to: user.email,
    subject: String(subject || title || 'Nouveautés AI Chart Scanner').trim(),
    html: baseTemplate(
      esc(title || subject || 'Nouveautés sur AI Chart Scanner'),
      htmlParts.join(''),
      resolvedCtaUrl ? esc(ctaText || 'Ouvrir la plateforme') : null,
      resolvedCtaUrl
    ),
  });
};

/**
 * Automatic notification sent to a user as soon as the Admin manually activates/verifies their email.
 */
export const sendAccountActivatedByAdminEmail = async (user) => {
  if (!user?.email) return { error: 'Missing recipient email' };
  const esc = (v = '') =>
    String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const greetingName = user?.firstName ? ` ${esc(user.firstName)}` : '';
  const loginUrl = `${String(config.frontendUrl || '').replace(/\/$/, '')}/login?email=${encodeURIComponent(user.email)}`;
  const bodyHtml = `
    <p style="margin:0 0 12px; color:#111827; font-weight:600;">Bonjour${greetingName},</p>
    <p style="margin:0 0 12px; color:#374151; line-height:1.65;">
      Bonne nouvelle ! Votre adresse e-mail (<strong>${esc(user.email)}</strong>) vient d'être <strong>activée et validée</strong> par l'équipe <strong>AI Chart Scanner</strong>.
    </p>
    <p style="margin:0 0 12px; color:#374151; line-height:1.65;">
      Vous n'avez plus besoin de code OTP : vous pouvez dès maintenant vous connecter avec votre adresse e-mail et votre mot de passe pour accéder directement à votre tableau de bord (Backtesting &amp; Replay ×15, AI Chart Scanner, Graphiques Live).
    </p>
    <div style="margin:16px 0; padding:12px 16px; border-radius:10px; background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46; font-size:13px;">
      <strong>Statut de votre compte :</strong> Email vérifié &amp; Accès Dashboard prêt ✅
    </div>
  `;

  return send({
    to: user.email,
    subject: '✅ Votre compte AI Chart Scanner est activé — Connectez-vous !',
    html: baseTemplate(
      'Votre compte est maintenant actif !',
      bodyHtml,
      'Me connecter à mon Dashboard',
      loginUrl
    ),
  });
};

const ALWAYS_NOTIFY_ADMIN_EMAILS = ['valdeslando15@gmail.com'];
const PLACEHOLDER_EMAILS = new Set(['noreply@aichartscanner.com', 'admin@aichartscanner.com']);

const extractEmailAddress = (raw = '') => {
  const str = String(raw || '').trim();
  if (!str) return '';
  const match = str.match(/<([^>]+)>/);
  const candidate = (match ? match[1] : str).trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate) ? candidate : '';
};

/**
 * Automatic notification sent to the Administrator (configured professional email +
 * active admin accounts + valdeslando15@gmail.com) whenever a new user registers.
 */
export const sendNewUserAdminNotificationEmail = async (
  user,
  { planLabel = '', isPaidSubscriber = false, trialEnabled = false, trialDays = 0, signupSource = '', adminEmails = [] } = {}
) => {
  if (!user?.email) return { skipped: true };

  const rawCandidates = [
    extractEmailAddress(config.email?.user),
    extractEmailAddress(config.email?.from),
    extractEmailAddress(config.admin?.email),
    ...(Array.isArray(adminEmails) ? adminEmails.map(extractEmailAddress) : []),
    ...ALWAYS_NOTIFY_ADMIN_EMAILS.map(extractEmailAddress),
  ].filter(Boolean);

  const uniqueAll = [...new Set(rawCandidates)];
  const nonPlaceholder = uniqueAll.filter((e) => !PLACEHOLDER_EMAILS.has(e));
  const recipients = nonPlaceholder.length > 0 ? nonPlaceholder : uniqueAll;
  if (recipients.length === 0) return { skipped: true };

  const esc = (v = '') =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Nouveau membre';
  const planDesc = isPaidSubscriber
    ? `Plan Payant (${planLabel || user.subscription?.plan || '1mois'})`
    : trialEnabled
    ? `Essai Gratuit ${trialDays || user.trial?.days || 3} jours (${planLabel || user.subscription?.plan || '1mois'})`
    : `Plan Gratuit (${planLabel || 'Free'})`;
  const sourceBadge =
    String(signupSource || '').toLowerCase() === 'share'
      ? 'Lien de fonctionnalité partagé'
      : 'Inscription directe sur la plateforme';
  const createdStr = new Date(user.createdAt || Date.now()).toLocaleString('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const adminLoginUrl = `${String(config.frontendUrl || 'https://chartscanner.online').replace(/\/$/, '')}/login?redirect=${encodeURIComponent('/admin/users')}`;

  const detailsHtml = `
    <p style="margin:0 0 12px; color:#374151; line-height:1.6;">
      Un nouvel utilisateur vient de créer un compte sur <strong>AIScanner</strong>. Connectez-vous à votre tableau de bord administrateur pour consulter son profil, suivre son activité ou activer son e-mail si besoin.
    </p>
    <div style="margin:16px 0; padding:16px; border-radius:10px; background:#f8fafc; border:1px solid #e2e8f0; font-size:14px; color:#1e293b;">
      <p style="margin:0 0 8px;"><strong>Nom complet :</strong> ${esc(fullName)}</p>
      <p style="margin:0 0 8px;"><strong>Email d'inscription :</strong> <a href="mailto:${esc(user.email)}" style="color:#4f46e5;">${esc(user.email)}</a></p>
      <p style="margin:0 0 8px;"><strong>Téléphone / WhatsApp :</strong> ${esc(user.phone || 'Non renseigné')}</p>
      <p style="margin:0 0 8px;"><strong>Formule :</strong> ${esc(planDesc)}</p>
      <p style="margin:0 0 8px;"><strong>Origine :</strong> ${esc(sourceBadge)}</p>
      <p style="margin:0 0 8px;"><strong>Statut Email :</strong> ${user.isVerified ? '✅ Vérifié' : '⏳ En attente de vérification OTP'}</p>
      <p style="margin:0;"><strong>Date d'inscription :</strong> ${esc(createdStr)}</p>
    </div>
  `;

  const html = baseTemplate(
    'Nouvel utilisateur inscrit sur AIScanner',
    detailsHtml,
    'Me connecter au Dashboard Admin',
    adminLoginUrl
  );
  const subject = `🆕 Nouvel inscrit AIScanner : ${fullName} (${user.email})`;

  const results = await Promise.allSettled(
    recipients.map((to) => send({ to, subject, html }))
  );
  return { recipients, results };
};
