import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ProjectsEditor from './ProjectsEditor';

const project = {
  slug: 'demo',
  repo: 'demo',
  title: 'Demo',
  summary: { en: '', fr: '' },
  stack: [],
  projectStatus: 'paused',
};

const render = (errorAt: (path: string) => string | undefined) =>
  renderToStaticMarkup(
    <ProjectsEditor
      projects={[project]}
      patch={() => {}}
      errorAt={errorAt}
      hasErrorsUnder={() => false}
    />,
  );

describe('ProjectsEditor project status', () => {
  it('shows the error and links it to the select', () => {
    const html = render((path) =>
      path === 'projects.0.projectStatus' ? 'Invalid value.' : undefined,
    );
    expect(html).toMatch(
      /<select[^>]*aria-invalid="true"[^>]*aria-describedby="projects\.0-projectStatus-error"/,
    );
    expect(html).toContain(
      '<p id="projects.0-projectStatus-error" class="text-sm text-destructive">Invalid value.</p>',
    );
  });

  it('shows nothing without an error', () => {
    const html = render(() => undefined);
    expect(html).not.toContain('projectStatus-error');
  });
});
