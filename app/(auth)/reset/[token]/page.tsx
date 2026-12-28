import type { Metadata } from "next";
import { AccountForm } from "@/components/AccountForm";
import { isResetTokenActive } from "@/lib/accounts";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwords";
import { InvalidLink, LinkPage } from "../../LinkPage";

// The address contains a secret, so keep it out of referrers and search engines.
export const metadata: Metadata = {
  title: "New password",
  referrer: "no-referrer",
  robots: { index: false },
};

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await isResetTokenActive(token))) return <InvalidLink />;

  return (
    <LinkPage title="Choose a new password">
      <AccountForm mode="reset" token={token} minPasswordLength={MIN_PASSWORD_LENGTH} />
    </LinkPage>
  );
}
