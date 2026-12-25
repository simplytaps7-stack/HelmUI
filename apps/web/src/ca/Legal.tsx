// Privacy notice (/privacy) and terms (/terms). Text describes what the code does today; keep PRIVACY_VERSION equal to the API's (routes/tax-notices.ts).
export const PRIVACY_VERSION = '2026-12-25';
// Fill in before launch (company, address, contact and grievance officer): Indian law expects them on this page.
const OPERATOR = '';

const S = ({ h, children }: { h: string; children: any }) => <section><h2 style={{ font: '400 24px Georgia,serif', margin: '30px 0 8px' }}>{h}</h2>{children}</section>;
const contact = OPERATOR || 'The operator’s name, address and grievance contact are not published yet. Until they are, use HelmUI with example data only.';

function Privacy() {
  return <>
    <S h="What we hold"><ul>
      <li>Your account: name, email address and profile picture from Google, or a guest account for the demo.</li>
      <li>Case records you enter: client names, PAN, GSTIN, notices, amounts, notes and draft replies.</li>
      <li>Documents uploaded by the professional or by the client through a private link.</li>
      <li>A history of who did what and when, including approvals.</li></ul></S>
    <S h="Why we use it"><p>To prepare, review and record replies to tax notices, and to show the professional what is due. We do not sell it or use it for advertising.</p></S>
    <S h="Who can see it"><ul>
      <li>The tax professional and the members of their firm. A client sees only their own upload link.</li>
      <li>The people who run the HelmUI server.</li>
      <li>An AI provider, when AI help is used. PAN, GSTIN and Aadhaar numbers written in the usual form are replaced before text is sent, and so is the client’s name when a tax reply is drafted. Amounts, questions and other details are sent, and attached images are sent as they are.</li>
      <li>Google, if you sign in with Google or connect Gmail or Calendar.</li></ul></S>
    <S h="How long we keep it"><ul>
      <li>Documents and case records stay until the professional deletes them. Guest demo workspaces are removed 60 days after the last sign-in.</li>
      <li>Activity, approvals and tasks are kept for one year by default. The history inside each tax case stays with the case.</li>
      <li>Chats and temporary data are removed after 7 days by default.</li></ul></S>
    <S h="Cookies"><p>One cookie keeps you signed in for up to 30 days. There are no advertising or analytics cookies. The demo also keeps its settings in your browser.</p></S>
    <S h="Your choices"><p>Account holders can download all their data and delete their account in Memory &amp; settings. Anyone can ask to see, correct or delete their data, or withdraw consent. If you are a client, ask your tax professional first, because they decide how your records are used and may have to keep some by law.</p></S>
    <S h="Contact"><p>{contact}</p></S>
  </>;
}

function Terms() {
  return <>
    <S h="What HelmUI is"><p>A workspace that helps tax professionals read notices, organise evidence and prepare replies. HelmUI is not a law firm or a chartered accountant, and does not give legal or tax advice.</p></S>
    <S h="You stay responsible"><p>AI text can be wrong. A qualified professional must check facts, amounts, legal references and deadlines, approve the reply, and file it. HelmUI does not file replies with any tax department.</p></S>
    <S h="Client information"><p>Upload only records you are allowed to use, and tell your client how they will be used. Use example data only in the demo.</p></S>
    <S h="Fair use"><p>Do not break the law, reach other people’s data, or disturb the service.</p></S>
    <S h="Your content"><p>Your records and documents stay yours. You allow HelmUI to store and process them only to run the service for you.</p></S>
    <S h="Availability"><p>HelmUI is under development and may change or stop. Keep your own copies of important documents.</p></S>
    <S h="Contact"><p>{contact}</p></S>
  </>;
}

export default function Legal({ page }: { page: 'privacy' | 'terms' }) {
  const other = page === 'privacy' ? 'terms' : 'privacy';
  return <div style={{ minHeight: '100vh', background: '#f8f6f1', color: '#22241e', font: '16px/1.65 system-ui,sans-serif', padding: '40px 20px 70px' }}>
    <main style={{ maxWidth: 720, margin: '0 auto' }}>
      <p><a href="/"><u>← HelmUI</u></a></p>
      <h1 style={{ font: '400 clamp(36px,6vw,54px)/1.1 Georgia,serif', letterSpacing: -1.5, margin: '20px 0 10px' }}>{page === 'privacy' ? 'Privacy notice' : 'Terms of use'}</h1>
      <p>Version {PRIVACY_VERSION}</p>
      <p role="note" style={{ background: '#e8ebd9', padding: '12px 16px', borderRadius: 6 }}>Draft. A lawyer has not reviewed this text yet.</p>
      {page === 'privacy' ? <Privacy /> : <Terms />}
      <p style={{ marginTop: 36 }}><a href={`/${other}`}><u>{other === 'terms' ? 'Terms of use' : 'Privacy notice'}</u></a> · <a href="/third-party-notices.txt"><u>Open-source licences</u></a></p>
    </main>
  </div>;
}
