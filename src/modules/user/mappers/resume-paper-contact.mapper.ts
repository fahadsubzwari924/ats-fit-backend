import { ContactInfo } from '../../resume-tailoring/interfaces/resume-extracted-keywords.interface';
import { ResumeContactLinkLabel } from '../enums/resume-paper.enum';
import {
  ResumePaperContact,
  ResumePaperContactLink,
} from '../interfaces/resume-paper.interface';

const HTTP_SCHEME = /^https?:\/\//i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
/** "site.dev:8080/x" looks like a scheme but is a host with a port. */
const HOST_WITH_PORT = /^[^/:]+:\d+(\/|$)/;

const LINK_FIELDS: ReadonlyArray<[keyof ContactInfo, ResumeContactLinkLabel]> =
  [
    ['linkedin', ResumeContactLinkLabel.LINKEDIN],
    ['portfolio', ResumeContactLinkLabel.PORTFOLIO],
    ['github', ResumeContactLinkLabel.GITHUB],
  ];

const textOrNull = (value: string | null | undefined): string | null =>
  value?.trim() ? value.trim() : null;

/**
 * A link as written on the resume ("linkedin.com/in/ada") made openable
 * (https:// added). Any other scheme (javascript:, mailto:...) is dropped.
 */
export function toContactUrl(value: string | null | undefined): string | null {
  const text = textOrNull(value);
  if (!text) return null;
  if (HTTP_SCHEME.test(text)) return text;
  if (ANY_SCHEME.test(text) && !HOST_WITH_PORT.test(text)) return null;
  return `https://${text}`;
}

export function toPaperContact(
  contactInfo: Partial<ContactInfo> | undefined,
  title: string | null | undefined,
): ResumePaperContact {
  const links: ResumePaperContactLink[] = [];
  for (const [field, label] of LINK_FIELDS) {
    const url = toContactUrl(contactInfo?.[field]);
    if (url) links.push({ label, url });
  }
  return {
    name: textOrNull(contactInfo?.name),
    title: textOrNull(title),
    email: textOrNull(contactInfo?.email),
    phone: textOrNull(contactInfo?.phone),
    location: textOrNull(contactInfo?.location),
    links,
  };
}
