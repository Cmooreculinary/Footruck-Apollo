import LegalText from "@/components/LegalText";
import PageShell from "@/components/PageShell";
import { LEGAL } from "@/config/legal";

const LegalPage = ({ document }) => {
  const { title, intro } = LEGAL[document];
  return <PageShell title={title} intro={intro} path={`/${document}`}><LegalText document={document} /></PageShell>;
};

export default LegalPage;
