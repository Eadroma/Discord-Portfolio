import type { Project } from '../content/types';

/** True once any case-study section is written: otherwise the page has nothing to read. */
export const hasCaseStudy = (project: Project): boolean =>
  project.problem !== undefined ||
  project.result !== undefined ||
  project.lessons !== undefined ||
  (project.choices?.length ?? 0) > 0 ||
  (project.images?.length ?? 0) > 0;
