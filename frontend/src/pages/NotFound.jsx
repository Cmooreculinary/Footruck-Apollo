import { Link } from "react-router-dom";
import PageShell, { primaryButton } from "@/components/PageShell";

const NotFound = () => (
  <PageShell title="Page not found" heading="That page is not here" path="" intro="The address may be old or mistyped. Your saved work is safe.">
    <Link to="/dashboard" className={primaryButton}>Go to your dashboard</Link>
  </PageShell>
);

export default NotFound;
