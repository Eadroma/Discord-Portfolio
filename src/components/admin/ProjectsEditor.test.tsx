// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { profile } from '@/content/profile';
import type { Profile } from '@/content/profile';
import { shownIssues, validateProfile } from '@/lib/profileSchema';
import ProjectsEditor from './ProjectsEditor';

const STATUS = 'projects.0-projectStatus';

/** The admin page's draft and publish flow (Admin.tsx), reduced to what the status field needs. */
const AdminHarness: React.FC<{ start: Profile; put: (draft: Profile) => void }> = ({
  start,
  put,
}) => {
  const [draft, setDraft] = useState(start);
  const [attempted, setAttempted] = useState(false);
  const issues = shownIssues(draft, attempted, []);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setAttempted(true);
        if (validateProfile(draft).ok) put(draft);
      }}
    >
      <ProjectsEditor
        projects={draft.projects ?? []}
        patch={(edit) => {
          setDraft((current) => {
            const next = structuredClone(current);
            edit(next);
            return next;
          });
        }}
        errorAt={(path) => {
          const issue = issues.find((i) => i.path === path);
          return issue && i18n.t(`admin.issues.${issue.code}`);
        }}
        hasErrorsUnder={() => false}
      />
    </form>
  );
};

const withStatus = (projectStatus: string): Profile => {
  const p = structuredClone(profile);
  p.projects = [
    { slug: 'demo', repo: 'demo', title: 'Demo', summary: { en: 'Demo', fr: 'Démo' }, stack: [] },
  ];
  p.projects[0].projectStatus = projectStatus;
  return p;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  await i18n.changeLanguage('en');
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
});

function mount(start: Profile) {
  const put = vi.fn<(draft: Profile) => void>();
  act(() => {
    root.render(<AdminHarness start={start} put={put} />);
  });
  const select = () => container.querySelector<HTMLSelectElement>(`select[id="${STATUS}"]`);
  const error = () => container.querySelector(`[id="${STATUS}-error"]`);
  return {
    put,
    select,
    error,
    publish: () => {
      act(() => {
        container.querySelector('form')?.requestSubmit();
      });
    },
    // What the browser does when the visitor picks an option.
    choose: (value: string) => {
      act(() => {
        const el = select();
        if (!el) throw new Error('status select not found');
        el.value = value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
    },
  };
}

describe('ProjectsEditor project status', () => {
  it('blocks publishing on an unknown status, then clears the error once a status is picked', () => {
    const admin = mount(withStatus('paused'));

    admin.publish();
    expect(admin.put).not.toHaveBeenCalled();
    // A blank, disabled, selected option stands for the unknown value.
    const blank = admin.select()?.querySelector('option:disabled');
    expect(blank?.getAttribute('value')).toBe('paused');
    expect(admin.select()?.value).toBe('paused');
    expect(admin.select()?.getAttribute('aria-invalid')).toBe('true');
    expect(admin.select()?.getAttribute('aria-describedby')).toBe(`${STATUS}-error`);
    expect(admin.error()?.textContent).toBe(i18n.t('admin.issues.invalidType'));

    admin.choose('done');
    expect(admin.error()).toBeNull();
    expect(admin.select()?.querySelector('option:disabled')).toBeNull();
    expect(admin.select()?.value).toBe('done');
    expect(admin.select()?.hasAttribute('aria-invalid')).toBe(false);

    admin.publish();
    expect(admin.put).toHaveBeenCalledOnce();
    expect(admin.put.mock.calls[0][0].projects?.[0]?.projectStatus).toBe('done');
  });

  it('shows no error and no blank option for a known status', () => {
    const admin = mount(withStatus('ongoing'));
    admin.publish();
    expect(admin.put).toHaveBeenCalledOnce();
    expect(admin.error()).toBeNull();
    expect(admin.select()?.querySelector('option:disabled')).toBeNull();
    expect(admin.select()?.value).toBe('ongoing');
  });
});

describe('ProjectsEditor summary', () => {
  it('shows the limit and both lengths, and blocks a summary longer than 140 characters', () => {
    const start = withStatus('ongoing');
    const project = start.projects?.[0];
    if (!project) throw new Error('no project');
    project.summary = { en: 'x'.repeat(141), fr: 'Démo' };
    const admin = mount(start);
    expect(container.textContent).toContain(
      i18n.t('admin.hints.summary', { max: 140, en: 141, fr: 4 }),
    );

    admin.publish();
    expect(admin.put).not.toHaveBeenCalled();
    expect(container.querySelector('[id="projects.0-summary-en-error"]')?.textContent).toBe(
      i18n.t('admin.issues.summaryTooLong', { max: 140 }),
    );
    expect(container.querySelector('[id="projects.0-summary-fr-error"]')).toBeNull();
  });
});
