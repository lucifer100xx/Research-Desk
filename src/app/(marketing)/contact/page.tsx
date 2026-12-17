import type { Metadata } from "next";
import { Prose } from "../prose";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <Prose title="Contact">
      {email ? (
        <p>
          Questions, feedback or a problem with your account? Email{" "}
          <a className="text-primary underline" href={`mailto:${email}`}>{email}</a> and a person will get back to you.
        </p>
      ) : (
        <p>Contact details haven't been set up for this ResearchDesk deployment yet. Ask the person who invited you, or your workspace owner.</p>
      )}
    </Prose>
  );
}
