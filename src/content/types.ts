// Pure types, no JSON import: api/ (compiled for Node by Vercel) imports them too.

export interface Localized {
  en: string;
  fr: string;
}

export interface Experience {
  company: string;
  position: Localized;
  /** YYYY-MM-DD, read as UTC by src/lib/dates.ts */
  startDate: string;
  /** null while the job is current */
  endDate: string | null;
  description?: Localized;
  /** Up to 10 names of 30 characters at most, shown as language chips. */
  stack?: string[];
  /** Key result in one sentence, 160 characters at most. */
  highlight?: Localized;
}

export interface Skill {
  name: string;
  /** https URL of a small logo */
  icon?: string;
}

export interface Profile {
  name: string;
  jobTitle: Localized;
  description: Localized;
  location: Localized;
  /** Availability line under the name, like a Discord custom status. */
  status?: Localized;
  /** Whole years in the trade (1 to 80), shown in the profile header; absent until written. */
  yearsOfExperience?: number;
  email: string;
  phone: string;
  /** `github` is a username, used for the repos panel; `discord` is shown as @handle on the contact card. */
  socials: { linkedin: string; github: string; discord?: string };
  /** Profile banner gradient, as #RRGGBB colors. */
  theme: { primary: string; accent: string };
  skills: Skill[];
  experiences: Experience[];
  /** Case studies at /projets/:slug; the first three are pinned on the home page. */
  projects?: Project[];
  /** GitHub repo names left out of the home page list, on top of forks, archived repos and repos without a description. */
  hiddenRepos?: string[];
}

export interface ProjectImage {
  /** "/projects/<file>" (in public/) or an https URL */
  src: string;
  alt: Localized;
}

/** Everything but the facts is optional: a section shows only once it is written. */
export interface Project {
  /** URL segment: lowercase letters, digits and dashes */
  slug: string;
  /** Repository name under socials.github */
  repo: string;
  title: string;
  summary: Localized;
  stack: string[];
  role?: Localized;
  period?: Localized;
  /**
   * "ongoing" or "done", enforced by profileSchema. Named so it is not mistaken for the
   * availability `status`; typed string because JSON imports widen literals.
   */
  projectStatus?: string;
  /** https link to try it */
  demo?: string;
  images?: ProjectImage[];
  problem?: Localized;
  choices?: { title: Localized; text: Localized }[];
  result?: Localized;
  lessons?: Localized;
}
