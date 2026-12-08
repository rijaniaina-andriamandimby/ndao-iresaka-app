import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { APP_AUTHOR, APP_CONTACT_EMAIL, APP_NAME, APP_VERSION, APP_YEAR, LEGAL_UPDATED } from '../lib/app'
import LegalLinks from '../components/LegalLinks'

function LegalLayout({ title, children }) {
  const navigate = useNavigate()
  useEffect(() => { window.scrollTo(0, 0); document.title = `${title} · ${APP_NAME}` ; return () => { document.title = APP_NAME } }, [title])
  return (
    <main className="legal-page">
      <article className="legal">
        <button type="button" className="small back legal-back" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}>
          <ArrowLeft size={14} aria-hidden="true" /> Back
        </button>
        <Link to="/"><img className="brand-logo" src="/logo.png" alt={APP_NAME} width="774" height="239" /></Link>
        <h1>{title}</h1>
        <p className="muted small">Last updated: {LEGAL_UPDATED}</p>
        {children}
      </article>
      <small className="legal-credit"><LegalLinks /> · {APP_VERSION} · © {APP_YEAR} {APP_AUTHOR}</small>
    </main>
  )
}

const Mail = () => <a href={`mailto:${APP_CONTACT_EMAIL}`}>{APP_CONTACT_EMAIL}</a>

export function Terms() {
  return (
    <LegalLayout title="Terms of Use">
      <p>Welcome to {APP_NAME}. These Terms of Use ("Terms") govern your use of the {APP_NAME} web application and related services (the "Service"), operated by {APP_AUTHOR} ("we", "us"). By creating an account or using the Service you agree to these Terms. If you do not agree, please do not use the Service.</p>

      <h2>1. Eligibility</h2>
      <p>You must be at least 13 years old, or the minimum age required to use online services in your country if it is higher. If you are under the age of majority, you confirm that a parent or guardian allows you to use the Service.</p>

      <h2>2. Your account</h2>
      <p>You can sign up with an email address and password, or with your Google account. You agree to provide accurate information, keep your credentials confidential, and tell us promptly if you suspect unauthorized access. You are responsible for all activity under your account. Your display name, username, profile picture and "about" text are visible to other signed-in users.</p>

      <h2>3. Acceptable use</h2>
      <p>You agree not to use the Service to:</p>
      <ul>
        <li>harass, threaten, bully or abuse others, or post hateful or discriminatory content;</li>
        <li>share illegal content, or content that sexually exploits or endangers minors;</li>
        <li>send spam, scams, phishing, malware or other harmful files;</li>
        <li>impersonate another person or misrepresent your identity;</li>
        <li>infringe the intellectual property or privacy rights of others, or share other people's private information without permission;</li>
        <li>attempt to access accounts or data that are not yours, probe or bypass security measures, scrape the Service, or disrupt its operation.</li>
      </ul>

      <h2>4. Your content</h2>
      <p>You keep ownership of the messages, images, files and voice messages you send ("Your Content"). You grant us a limited, non-exclusive licence to store, transmit and display Your Content solely to operate the Service, for example to deliver your messages to the people you are talking to. You are responsible for Your Content and confirm that you have the right to share it. Messages and attachments are visible to the members of the conversation they are sent in; we cannot prevent a recipient from copying or sharing what you send.</p>

      <h2>5. Files and voice messages</h2>
      <p>Uploads are limited in type and size (currently 25 MB per file). Do not upload files you do not have the right to share. We may remove files that break these Terms or that put the Service or other users at risk.</p>

      <h2>6. Voice and video calls</h2>
      <p>The Service lets you place one-to-one voice and video calls. Calls require microphone (and, for video, camera) access, which your browser asks you to allow. Calls are not recorded by us. You may not record, broadcast or share another person's call without their consent, and the acceptable-use rules above apply to calls. Call quality depends on your devices and network, and calls are not suitable for emergencies. You can only receive a call while {APP_NAME} is open in your browser.</p>

      <h2>7. Moderation, suspension and termination</h2>
      <p>We may warn, restrict, suspend or delete accounts or content that violate these Terms or the law, or that put the Service or other users at risk. You may stop using the Service at any time and may ask us to delete your account (see our <Link to="/privacy">Privacy Policy</Link>).</p>

      <h2>8. Availability and changes to the Service</h2>
      <p>We work to keep the Service available, but we do not guarantee uninterrupted or error-free operation. We may add, change or remove features, or discontinue the Service, with or without notice where reasonably possible.</p>

      <h2>9. No warranty</h2>
      <p>The Service is provided "as is" and "as available", without warranties of any kind, express or implied, including fitness for a particular purpose and non-infringement, to the extent permitted by law. The Service is not end-to-end encrypted and should not be used for highly sensitive information or emergencies.</p>

      <h2>10. Limitation of liability</h2>
      <p>To the maximum extent permitted by law, we are not liable for indirect, incidental or consequential damages, or for loss of data, profits or goodwill arising from your use of the Service. Nothing in these Terms excludes liability that cannot be excluded under applicable law.</p>

      <h2>11. Changes to these Terms</h2>
      <p>We may update these Terms from time to time. When we make material changes we will update the date above and, where appropriate, notify you in the Service. Continuing to use the Service after changes take effect means you accept the updated Terms.</p>

      <h2>12. Governing law</h2>
      <p>These Terms are governed by the laws of Madagascar, without regard to conflict-of-law rules, and subject to any mandatory consumer-protection rights you have in your country of residence.</p>

      <h2>13. Contact</h2>
      <p>Questions about these Terms? Write to us at <Mail />.</p>
    </LegalLayout>
  )
}

export function Privacy() {
  return (
    <LegalLayout title="Privacy Policy">
      <p>This Privacy Policy explains what personal data {APP_NAME} collects, why, who can see it, and the choices you have. {APP_NAME} is operated by {APP_AUTHOR} (the "controller", "we", "us").</p>

      <h2>1. Data we collect</h2>
      <ul>
        <li><strong>Account data:</strong> email address and a securely hashed password (if you sign up with email), or the basic profile returned by Google (name, email address, profile picture) if you sign in with Google.</li>
        <li><strong>Profile data:</strong> display name, username, profile picture and "about" text that you choose or edit.</li>
        <li><strong>Content you send:</strong> text messages, images, files and voice messages, plus related details such as sending time, file name, size and type, and whether a message was edited or deleted.</li>
        <li><strong>Call data:</strong> for each voice or video call, who called whom, the type (voice or video), the time, the outcome (answered, missed, declined) and the duration, plus short-lived technical connection messages needed to set up the call. The audio and video of calls are <strong>not recorded or stored</strong>.</li>
        <li><strong>Activity data:</strong> whether you are online, your "last seen" time, when you last read a conversation (used for read receipts and unread counters), and "typing" indicators (short-lived, not stored).</li>
        <li><strong>Technical data:</strong> a session token stored in your browser so you stay signed in, and standard server logs (such as IP address and request time) kept by our infrastructure providers for security and reliability.</li>
      </ul>
      <p>We do not use advertising or third-party analytics trackers, and we do not sell your personal data.</p>

      <h2>2. How we use your data</h2>
      <ul>
        <li>to create and secure your account and sign you in;</li>
        <li>to set up and display voice and video calls and keep a call log;</li>
        <li>to deliver messages and files in real time and show conversations, search results and unread counters;</li>
        <li>to display your profile and online status to other users so they can find and talk to you;</li>
        <li>to send service emails such as account confirmation and password reset;</li>
        <li>to prevent abuse, investigate security issues and comply with the law.</li>
      </ul>

      <h2>3. Who can see your data</h2>
      <ul>
        <li><strong>Other signed-in users</strong> can see your display name, username, profile picture, "about" text, online status and last-seen time, and can find you in the users directory and search.</li>
        <li><strong>Members of a conversation</strong> can see the messages and attachments sent in it, and read receipts. A short call log (for example "Voice call · 2:05" or "Missed video call") is added to the conversation.</li>
        <li><strong>The person you call</strong> receives your call and, once connected, your audio and video. Calls are sent directly between your devices (peer-to-peer); as a result, the other party may be able to see your network (IP) address, which is inherent to this technology. If a direct connection is impossible, the media passes through a relay (TURN) server run by a service provider, without being stored.</li>
        <li><strong>Your email address</strong> is not shown to other users.</li>
        <li>Access to data is restricted by database access rules (row-level security) so that people only reach conversations they belong to; attachments are stored in a private bucket.</li>
      </ul>

      <h2>4. Service providers</h2>
      <p>We rely on trusted providers to run the Service, who process data on our behalf:</p>
      <ul>
        <li><strong>Supabase</strong> for authentication, database, file storage and real-time messaging;</li>
        <li><strong>Google</strong>, if you choose "Continue with Google" (governed by Google's own privacy policy);</li>
        <li><strong>An email delivery provider</strong> used to send confirmation and password-reset emails;</li>
        <li><strong>A hosting provider</strong> serving the web application;</li>
        <li><strong>Connectivity servers (STUN/TURN)</strong> that help two devices find each other and, when needed, relay a call. They see technical connection data (such as IP addresses), not the content of your messages.</li>
      </ul>
      <p>These providers may process data in countries other than your own. We only share what is needed to provide the Service.</p>

      <h2>5. Security</h2>
      <p>Data is encrypted in transit (HTTPS) and protected by access controls. Call audio and video are encrypted in transit by the browser's WebRTC technology. Messages are stored on our servers and are <strong>not end-to-end encrypted</strong>, which means the Service operator can technically access them. No online service is completely secure; please do not share highly sensitive information in conversations.</p>

      <h2>6. Retention and deletion</h2>
      <ul>
        <li>Messages and files are kept until you or the conversation members delete them or your account is deleted.</li>
        <li>Call records and call-log messages are kept with the conversation; the technical connection messages exchanged to set up a call are deleted as soon as the call ends.</li>
        <li>When you delete a message, its content is erased and replaced by a "message deleted" notice, and its attachments are removed from the conversation.</li>
        <li>You can edit your profile or profile picture at any time in the app.</li>
        <li>To delete your account and associated personal data, contact us at <a href={`mailto:${APP_CONTACT_EMAIL}`}>{APP_CONTACT_EMAIL}</a>. Messages you sent to other people may remain visible to them until removed, and backups are overwritten within a reasonable period.</li>
      </ul>

      <h2>7. Your rights</h2>
      <p>Depending on where you live, you may have the right to access, correct, export or delete your personal data, to object to or restrict some processing, and to withdraw consent. To exercise these rights, contact us at <Mail />. We will respond within a reasonable time. You may also lodge a complaint with your local data-protection authority.</p>

      <h2>8. Cookies and local storage</h2>
      <p>{APP_NAME} does not use advertising cookies. It stores a session token and a few preferences in your browser's local storage so that you stay signed in and the app works properly. You can clear this data in your browser settings, which will sign you out.</p>

      <h2>9. Children</h2>
      <p>The Service is not directed at children under 13, and we do not knowingly collect their data. If you believe a child has provided personal data, contact us and we will delete it.</p>

      <h2>10. Changes to this policy</h2>
      <p>We may update this policy from time to time. We will change the date above and, for material changes, inform you in the Service. Please review it periodically.</p>

      <h2>11. Contact</h2>
      <p>Questions or requests about privacy? Contact {APP_AUTHOR} at <Mail />. See also our <Link to="/terms">Terms of Use</Link>.</p>
    </LegalLayout>
  )
}
