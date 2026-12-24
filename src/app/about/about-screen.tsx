import { useUi } from "../ui.tsx";

export function AboutScreen() {
  const { words } = useUi();
  const { about } = words;
  return (
    <article className="about-screen">
      <h1>{about.title}</h1>
      <p className="lead">{about.lead}</p>
      <h2>{about.strengthsTitle}</h2>
      <p>{about.strengths}</p>
      <h2>{about.privacyTitle}</h2>
      {about.privacy.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <h2>{about.howTitle}</h2>
      {about.how.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <h2>{about.creditsTitle}</h2>
      <ul className="credits">
        {about.credits.map((credit) => (
          <li key={credit.name}>
            <a href={credit.url} rel="noreferrer">
              {credit.name}
            </a>
            <span>{credit.use}</span>
            <a className="hint" href={credit.licenceUrl} rel="noreferrer">
              {credit.licence}
            </a>
          </li>
        ))}
      </ul>
      <h2>{about.codeTitle}</h2>
      <p>{about.code}</p>
    </article>
  );
}
