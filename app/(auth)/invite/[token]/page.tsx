import type { Metadata } from "next";
import { AccountForm } from "@/components/AccountForm";
import { findActiveInvitation } from "@/lib/accounts";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwords";
import { InvalidLink, LinkPage } from "../../LinkPage";

// The address contains a secret, so keep it out of referrers and search engines.
export const metadata: Metadata = {
  title: "Invitation",
  referrer: "no-referrer",
  robots: { index: false },
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitation = await findActiveInvitation(token);
  if (!invitation) return <InvalidLink />;

  return (
    <LinkPage title={`Join ${invitation.family.name}`}>
      <p className="text-center text-gray-600 dark:text-gray-400">
        Create your account to share recipes, meal plans and notes with your family.
      </p>
      <AccountForm mode="register" token={token} minPasswordLength={MIN_PASSWORD_LENGTH} />
    </LinkPage>
  );
}
