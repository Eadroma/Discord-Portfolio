import type {
  Experience,
  Localized,
  Profile,
  Project,
  ProjectImage,
  Skill,
} from '../content/types.js';

// Checks a profile sent by the admin page before the server commits it, and the same rules
// run in the browser to show errors next to the fields. It rebuilds the object, so unknown keys
// never reach profile.json.

export const ISSUE_CODES = [
  'required',
  'tooLong',
  'tooMany',
  'invalidEmail',
  'invalidUrl',
  'invalidDate',
  'dateOrder',
  'invalidColor',
  'invalidUsername',
  'invalidRepoName',
  'duplicate',
  'invalidSlug',
  'invalidType',
] as const;
export type IssueCode = (typeof ISSUE_CODES)[number];

/** `path` names the field, e.g. "experiences.1.endDate" or "jobTitle.fr". */
export interface Issue {
  path: string;
  code: IssueCode;
}

export type ProfileValidation = { ok: true; profile: Profile } | { ok: false; issues: Issue[] };

export const PROFILE_LIMITS = {
  short: 80,
  status: 120,
  text: 600,
  phone: 30,
  skillName: 40,
  skills: 60,
  experiences: 30,
  projects: 12,
  longText: 2000,
  stack: 10,
  stackItem: 30,
  highlight: 160,
  // A pinned card shows the summary in full (design F).
  summary: 140,
  yearsOfExperience: 80,
  // The repos panel fetches 100 repos at most.
  hiddenRepos: 100,
} as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const GITHUB_USER = /^[A-Za-z0-9-]{1,39}$/;
// Discord's current usernames: lowercase letters, digits, "_" and ".".
const DISCORD_USER = /^[a-z0-9_.]{2,32}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
const LOCAL_IMAGE = /^\/projects\/[A-Za-z0-9._-]+$/;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// A real calendar day: "2023-02-30" matches the pattern but is not one.
const isDate = (v: string) =>
  DATE.test(v) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

const isHttpsUrl = (v: string) => {
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
};

export function validateProfile(input: unknown): ProfileValidation {
  const issues: Issue[] = [];
  const fail = (path: string, code: IssueCode) => issues.push({ path, code });

  const text = (value: unknown, path: string, max: number, required = true): string => {
    if (typeof value !== 'string') {
      if (required || value !== undefined)
        fail(path, value === undefined ? 'required' : 'invalidType');
      return '';
    }
    const trimmed = value.trim();
    if (required && !trimmed) fail(path, 'required');
    else if (trimmed.length > max) fail(path, 'tooLong');
    return trimmed;
  };

  const localized = (value: unknown, path: string, max: number): Localized => {
    if (!isObject(value)) {
      fail(path, value === undefined ? 'required' : 'invalidType');
      return { en: '', fr: '' };
    }
    return { en: text(value.en, `${path}.en`, max), fr: text(value.fr, `${path}.fr`, max) };
  };

  // Optional bilingual text: absent, or both languages filled.
  const optionalLocalized = (value: unknown, path: string, max: number): Localized | undefined => {
    const blank = (v: unknown) => v === undefined || (typeof v === 'string' && !v.trim());
    if (value === undefined || (isObject(value) && blank(value.en) && blank(value.fr))) {
      return undefined;
    }
    return localized(value, path, max);
  };

  // Up to 10 short names, from the admin's comma-separated field.
  const stackList = (value: unknown, path: string): string[] => {
    if (!Array.isArray(value)) {
      fail(path, 'invalidType');
      return [];
    }
    // A trailing comma in the admin's "Rust, Tauri," field leaves an empty item: skip it before counting.
    const blank = (s: unknown) => typeof s === 'string' && !s.trim();
    if (value.filter((s) => !blank(s)).length > PROFILE_LIMITS.stack) fail(path, 'tooMany');
    const stack: string[] = [];
    value.forEach((s: unknown, j) => {
      if (!blank(s)) stack.push(text(s, `${path}.${j}`, PROFILE_LIMITS.stackItem));
    });
    return stack;
  };

  if (!isObject(input)) return { ok: false, issues: [{ path: '', code: 'invalidType' }] };
  const p = input;

  const name = text(p.name, 'name', PROFILE_LIMITS.short);
  const jobTitle = localized(p.jobTitle, 'jobTitle', PROFILE_LIMITS.short);
  const description = localized(p.description, 'description', PROFILE_LIMITS.text);
  const location = localized(p.location, 'location', PROFILE_LIMITS.short);
  const status = optionalLocalized(p.status, 'status', PROFILE_LIMITS.status);
  const years = p.yearsOfExperience;
  if (
    years !== undefined &&
    !(
      Number.isInteger(years) &&
      Number(years) >= 1 &&
      Number(years) <= PROFILE_LIMITS.yearsOfExperience
    )
  ) {
    fail('yearsOfExperience', 'invalidType');
  }

  const email = text(p.email, 'email', PROFILE_LIMITS.short);
  if (email && !EMAIL.test(email)) fail('email', 'invalidEmail');
  const phone = text(p.phone, 'phone', PROFILE_LIMITS.phone);

  const socials = isObject(p.socials) ? p.socials : {};
  const linkedin = text(socials.linkedin, 'socials.linkedin', 200);
  if (linkedin && !isHttpsUrl(linkedin)) fail('socials.linkedin', 'invalidUrl');
  const github = text(socials.github, 'socials.github', 39);
  if (github && !GITHUB_USER.test(github)) fail('socials.github', 'invalidUsername');
  const discord = text(socials.discord, 'socials.discord', 32, false).replace(/^@/, '');
  if (discord && !DISCORD_USER.test(discord)) fail('socials.discord', 'invalidUsername');

  const theme = isObject(p.theme) ? p.theme : {};
  const primary = text(theme.primary, 'theme.primary', 7);
  if (primary && !COLOR.test(primary)) fail('theme.primary', 'invalidColor');
  const accent = text(theme.accent, 'theme.accent', 7);
  if (accent && !COLOR.test(accent)) fail('theme.accent', 'invalidColor');

  const skills: Skill[] = [];
  if (!Array.isArray(p.skills)) fail('skills', 'invalidType');
  else {
    if (p.skills.length > PROFILE_LIMITS.skills) fail('skills', 'tooMany');
    const seen = new Set<string>();
    p.skills.forEach((raw: unknown, i) => {
      const skill = isObject(raw) ? raw : {};
      const skillName = text(skill.name, `skills.${i}.name`, PROFILE_LIMITS.skillName);
      if (skillName && seen.has(skillName.toLowerCase())) fail(`skills.${i}.name`, 'duplicate');
      seen.add(skillName.toLowerCase());
      const icon = text(skill.icon, `skills.${i}.icon`, 300, false);
      if (icon && !isHttpsUrl(icon)) fail(`skills.${i}.icon`, 'invalidUrl');
      skills.push(icon ? { name: skillName, icon } : { name: skillName });
    });
  }

  const experiences: Experience[] = [];
  if (!Array.isArray(p.experiences)) fail('experiences', 'invalidType');
  else {
    if (p.experiences.length > PROFILE_LIMITS.experiences) fail('experiences', 'tooMany');
    p.experiences.forEach((raw: unknown, i) => {
      const e = isObject(raw) ? raw : {};
      const at = `experiences.${i}`;
      const startDate = text(e.startDate, `${at}.startDate`, 10);
      if (startDate && !isDate(startDate)) fail(`${at}.startDate`, 'invalidDate');
      let endDate: string | null = null;
      if (e.endDate !== null && e.endDate !== '' && e.endDate !== undefined) {
        endDate = text(e.endDate, `${at}.endDate`, 10);
        if (!isDate(endDate)) fail(`${at}.endDate`, 'invalidDate');
        else if (isDate(startDate) && endDate < startDate) fail(`${at}.endDate`, 'dateOrder');
      }
      const experience: Experience = {
        company: text(e.company, `${at}.company`, PROFILE_LIMITS.short),
        position: localized(e.position, `${at}.position`, PROFILE_LIMITS.short),
        startDate,
        endDate,
      };
      const expDescription = optionalLocalized(
        e.description,
        `${at}.description`,
        PROFILE_LIMITS.text,
      );
      if (expDescription) experience.description = expDescription;
      const expStack = e.stack === undefined ? [] : stackList(e.stack, `${at}.stack`);
      if (expStack.length) experience.stack = expStack;
      const highlight = optionalLocalized(e.highlight, `${at}.highlight`, PROFILE_LIMITS.highlight);
      if (highlight) experience.highlight = highlight;
      experiences.push(experience);
    });
  }

  const projects: Project[] = [];
  if (p.projects !== undefined && !Array.isArray(p.projects)) fail('projects', 'invalidType');
  else if (Array.isArray(p.projects)) {
    if (p.projects.length > PROFILE_LIMITS.projects) fail('projects', 'tooMany');
    const slugs = new Set<string>();
    p.projects.forEach((raw: unknown, i) => {
      const r = isObject(raw) ? raw : {};
      const at = `projects.${i}`;
      const slug = text(r.slug, `${at}.slug`, 60);
      if (slug && !SLUG.test(slug)) fail(`${at}.slug`, 'invalidSlug');
      else if (slugs.has(slug)) fail(`${at}.slug`, 'duplicate');
      slugs.add(slug);
      const repo = text(r.repo, `${at}.repo`, 100);
      if (repo && !REPO.test(repo)) fail(`${at}.repo`, 'invalidRepoName');

      const stack = stackList(r.stack, `${at}.stack`);

      const demo = text(r.demo, `${at}.demo`, 300, false);
      if (demo && !isHttpsUrl(demo)) fail(`${at}.demo`, 'invalidUrl');

      const images: ProjectImage[] = [];
      if (r.images !== undefined && !Array.isArray(r.images)) fail(`${at}.images`, 'invalidType');
      else if (Array.isArray(r.images)) {
        if (r.images.length > 6) fail(`${at}.images`, 'tooMany');
        r.images.forEach((img: unknown, j) => {
          const m = isObject(img) ? img : {};
          const src = text(m.src, `${at}.images.${j}.src`, 300);
          // Our own files, or https: never a javascript: or data: URL in an <img src>.
          if (src && !(LOCAL_IMAGE.test(src) || isHttpsUrl(src))) {
            fail(`${at}.images.${j}.src`, 'invalidUrl');
          }
          images.push({
            src,
            alt: localized(m.alt, `${at}.images.${j}.alt`, PROFILE_LIMITS.short * 2),
          });
        });
      }

      const choices: NonNullable<Project['choices']> = [];
      if (r.choices !== undefined && !Array.isArray(r.choices))
        fail(`${at}.choices`, 'invalidType');
      else if (Array.isArray(r.choices)) {
        if (r.choices.length > 6) fail(`${at}.choices`, 'tooMany');
        r.choices.forEach((c: unknown, j) => {
          const m = isObject(c) ? c : {};
          choices.push({
            title: localized(m.title, `${at}.choices.${j}.title`, PROFILE_LIMITS.short),
            text: localized(m.text, `${at}.choices.${j}.text`, PROFILE_LIMITS.text),
          });
        });
      }

      const role = optionalLocalized(r.role, `${at}.role`, PROFILE_LIMITS.short);
      const period = optionalLocalized(r.period, `${at}.period`, PROFILE_LIMITS.short);
      const projectStatus = (['ongoing', 'done'] as const).find((s) => s === r.projectStatus);
      if (r.projectStatus !== undefined && r.projectStatus !== '' && !projectStatus)
        fail(`${at}.projectStatus`, 'invalidType');
      const problem = optionalLocalized(r.problem, `${at}.problem`, PROFILE_LIMITS.longText);
      const result = optionalLocalized(r.result, `${at}.result`, PROFILE_LIMITS.longText);
      const lessons = optionalLocalized(r.lessons, `${at}.lessons`, PROFILE_LIMITS.longText);

      // Same key order as the file; empty optional parts are left out.
      projects.push({
        slug,
        repo,
        title: text(r.title, `${at}.title`, PROFILE_LIMITS.short),
        summary: localized(r.summary, `${at}.summary`, PROFILE_LIMITS.summary),
        stack,
        ...(role ? { role } : {}),
        ...(period ? { period } : {}),
        ...(projectStatus ? { projectStatus } : {}),
        ...(demo ? { demo } : {}),
        ...(images.length ? { images } : {}),
        ...(problem ? { problem } : {}),
        ...(choices.length ? { choices } : {}),
        ...(result ? { result } : {}),
        ...(lessons ? { lessons } : {}),
      });
    });
  }

  // Repo names left out of the home page list, from the admin's comma-separated field.
  const hiddenRepos: string[] = [];
  if (p.hiddenRepos !== undefined && !Array.isArray(p.hiddenRepos))
    fail('hiddenRepos', 'invalidType');
  else if (Array.isArray(p.hiddenRepos)) {
    const blank = (s: unknown) => typeof s === 'string' && !s.trim();
    if (p.hiddenRepos.filter((s) => !blank(s)).length > PROFILE_LIMITS.hiddenRepos)
      fail('hiddenRepos', 'tooMany');
    p.hiddenRepos.forEach((s: unknown, i) => {
      if (blank(s)) return;
      const name = text(s, `hiddenRepos.${String(i)}`, 100);
      if (name && !REPO.test(name)) fail(`hiddenRepos.${String(i)}`, 'invalidRepoName');
      hiddenRepos.push(name);
    });
  }

  if (issues.length) return { ok: false, issues };

  // Key order matches profile.json, so a commit diff only shows what changed.
  const profile: Profile = {
    name,
    jobTitle,
    description,
    location,
    ...(status ? { status } : {}),
    ...(typeof years === 'number' ? { yearsOfExperience: years } : {}),
    email,
    phone,
    theme: { primary, accent },
    socials: { linkedin, github, ...(discord ? { discord } : {}) },
    skills,
    experiences,
    ...(projects.length ? { projects } : {}),
    ...(hiddenRepos.length ? { hiddenRepos } : {}),
  };
  return { ok: true, profile };
}

/** Issues the admin form shows: live local ones after a first try, plus the server's last 400. */
export const shownIssues = (draft: unknown, attempted: boolean, serverIssues: Issue[]): Issue[] => {
  const live = attempted ? validateProfile(draft) : null;
  return [...(live && !live.ok ? live.issues : []), ...serverIssues];
};

const isIssue = (value: unknown): value is Issue => {
  if (typeof value !== 'object' || value === null) return false;
  const { path, code } = value as { path?: unknown; code?: unknown };
  return typeof path === 'string' && (ISSUE_CODES as readonly unknown[]).includes(code);
};

/**
 * Reads an API error body once: its code (`upstream` when unreadable) and its validation issues.
 * Issues without a text path or with an unknown code are dropped, so the form never breaks on them.
 */
export const readApiError = async (
  response: Response,
): Promise<{ error: string; issues: Issue[] }> => {
  try {
    const body = (await response.json()) as { error?: unknown; issues?: unknown };
    return {
      error: typeof body.error === 'string' ? body.error : 'upstream',
      issues: Array.isArray(body.issues) ? body.issues.filter(isIssue) : [],
    };
  } catch {
    return { error: 'upstream', issues: [] };
  }
};
