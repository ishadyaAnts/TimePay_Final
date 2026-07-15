// Simplified email stub for local development.
// For production, replace this with a real nodemailer implementation.
const sendEmail = async (options) => {
  console.log('--- [EMAIL STUB] --- (No email sent in local dev)');
  console.log(`  To:      ${options.to}`);
  console.log(`  Subject: ${options.subject}`);
  console.log(`  Body:    ${options.text || options.html}`);
  console.log('--------------------');
};

module.exports = sendEmail;